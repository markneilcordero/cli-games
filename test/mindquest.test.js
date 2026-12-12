const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Readable, Writable } = require('node:stream');
const { localOrigin, client } = require('../mindquest/ollama');
const { validateChallenge, skills } = require('../mindquest/protocol');
const { start, turn, review } = require('../mindquest/engine');
const { run, clean } = require('../mindquest');
function fixture() {
  return { title: 'Water shortage', briefing: 'The town has limited water.', goal: 'Restore supply fairly.',
    constraints: ['No outside assistance today.'], resources: [{ name: 'Budget', unit: 'credits', amount: 100 }, { name: 'Time', unit: 'hours', amount: 6 }],
    facts: ['A pipe leaks.', 'The reservoir is low.', 'Repairs require inspection.'],
    evidence: ['Pipe', 'Meter', 'Report', 'Supplier'].map((topic, i) => ({ id: 'e' + i, topic, finding: topic + ' finding' })),
    criteria: ['Check evidence', 'Compare costs', 'Consider uncertainty', 'Explain priorities', 'Anticipate consequences'] };
}
const response = () => ({ narrative: 'The inspection identifies the damaged pipe.', evidenceIds: ['e0'], changes: [] });
function feedback() {
  return { outcome: 'The repair can proceed.', skills: skills.map(skill => ({ skill, feedback: 'You sought evidence before acting.', nextStep: 'Compare alternatives explicitly.' })), strengths: ['Investigated the pipe.'], improvements: ['Consider distribution effects.'], alternative: 'Inspect first, reserving money for repair.', reflection: 'What would change your decision?' };
}
test('challenge validation rejects missing fields, excessive data, and duplicate evidence', () => {
  assert.deepEqual(validateChallenge(fixture()), fixture());
  for (const mutate of [c => delete c.facts, c => c.resources[0].amount = -1, c => c.evidence[1].id = 'e0', c => c.title = 'x'.repeat(1801)]) {
    const c = fixture(); mutate(c); assert.throws(() => validateChallenge(c));
  }
});
test('turns consume resources atomically and preserve fixed facts', async () => {
  const state = start(fixture(), 'medium');
  const reply = { ...response(), changes: [{ resource: 0, delta: -20, reason: 'Inspection fee' }] };
  const next = await turn({ chat: async () => reply }, 'local', state, 'act', 'Inspect because evidence matters.');
  assert.equal(next.resources[0].amount, 80);
  assert.equal(next.decisions, 1);
  assert.equal(state.history.length, 0);
  assert.equal(state.resources[0].amount, 100);
  assert.deepEqual(next.challenge, state.challenge);
  assert.deepEqual(next.revealed, ['e0']);
});
test('invalid turns cannot mutate state or exceed resources', async () => {
  for (const reply of [
    { ...response(), evidenceIds: ['invented'] },
    { ...response(), changes: [{ resource: 0, delta: -101, reason: 'Too expensive' }] },
    { ...response(), changes: [{ resource: 3, delta: -1, reason: 'Missing resource' }] },
    { ...response(), changes: [{ resource: 0, delta: 1, reason: 'Created money' }] },
    { ...response(), changes: [{ resource: 0, delta: -1, reason: 'Fee' }, { resource: 0, delta: -1, reason: 'Repeated fee' }] }
  ]) {
    const state = start(fixture(), 'easy'); const before = structuredClone(state);
    await assert.rejects(turn({ chat: async () => reply }, 'local', state, 'act', 'Inspect'));
    assert.deepEqual(state, before);
  }
  await assert.rejects(turn({ chat: async () => ({ ...response(), changes: [{ resource: 0, delta: -1, reason: 'Fee' }] }) }, 'local', start(fixture()), 'ask', 'What happened?'));
});
test('turn budget and decision budget are enforced', async () => {
  let state = start(fixture());
  const ai = { chat: async () => response() };
  for (let i = 0; i < 3; i++) state = await turn(ai, 'local', state, 'act', 'Inspect');
  await assert.rejects(turn(ai, 'local', state, 'ask', 'More?'));
  state = start(fixture());
  for (let i = 0; i < 10; i++) state = await turn(ai, 'local', state, 'ask', 'What evidence exists?');
  await assert.rejects(turn(ai, 'local', state, 'act', 'Inspect'));
});
test('review requires all five distinct skills', async () => {
  const result = feedback(); result.skills[1] = result.skills[0];
  await assert.rejects(review({ chat: async () => result }, 'local', start(fixture()), ''));
});
test('Ollama transport uses loopback and structured JSON; filters remote models', async () => {
  for (const url of ['https://localhost', 'http://example.com', 'http://localhost/path', 'http://user:secret@localhost', 'http://localhost/?x=1']) assert.throws(() => localOrigin(url));
  assert.equal(localOrigin('http://127.0.0.1:11434'), 'http://127.0.0.1:11434');
  const calls = [];
  const ai = client({ fetcher: async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => options.method === 'GET' ? { models: [{ name: 'local:4b' }, { name: 'remote-cloud' }, { name: 'remote', remote_host: 'elsewhere' }] } : { message: { content: JSON.stringify(response()) } } };
  } });
  assert.deepEqual(await ai.models(), ['local:4b']);
  const { turnSchema } = require('../mindquest/protocol');
  await ai.chat('local:4b', turnSchema, 'Instructions', {});
  assert.equal(calls[1].options.redirect, 'error');
  const payload = JSON.parse(calls[1].options.body);
  assert.deepEqual(payload.format, turnSchema);
  assert.equal(payload.stream, false);
  await assert.rejects(client({ fetcher: async () => ({ ok: true, json: async () => ({ message: { content: 'bad JSON' } }) }) }).chat('local', turnSchema, '', {}), /unreadable JSON/);
  await assert.rejects(client({ fetcher: async () => { throw new TypeError('network'); } }).models(), /Cannot reach/);
});
test('CLI completes investigation, decisions, reflection and replay without losing piped input', async () => {
  let text = '';
  const output = new Writable({ write(chunk, encoding, callback) { text += chunk; callback(); } });
  const ai = { models: async () => ['local'], chat: async (model, schema, instructions) => {
    if (schema.properties.briefing) return fixture();
    if (schema.properties.skills) return feedback();
    return response();
  } };
  await run({ ai, input: Readable.from(['1\n1\neasy\nWhat does inspection show?\n/evidence\n/act Inspect because evidence matters\n/act Repair the leak\n/act Check the supply\nI would compare costs.\n/quit\n']), output, args: [] });
  assert.match(text, /Pipe finding/);
  assert.match(text, /REFLECTION & FEEDBACK/);
  for (const skill of skills) assert.ok(text.includes(skill));
  assert.match(text, /Session complete/);
});
test('CLI retries a failed turn without advancing progress and supports EOF', async () => {
  let text = ''; let attempts = 0;
  const ai = { models: async () => ['local'], chat: async (m, schema) => {
    if (schema.properties.briefing) return fixture();
    if (++attempts === 1) throw new Error('Temporary failure');
    return response();
  } };
  await run({ ai, args: ['--model', 'local'], input: Readable.from(['1\n\n/act Inspect\nr\n/status\n']), output: new Writable({ write(c, e, cb) { text += c; cb(); } }) });
  assert.equal(attempts, 2);
  assert.match(text, /Temporary failure/);
  assert.match(text, /Decisions: 1\/3/);
  assert.match(text, /Thanks for playing/);
});
test('terminal output strips controls', () => {
  assert.equal(clean('\x1b[2Jhello\x07'), 'hello');
});
