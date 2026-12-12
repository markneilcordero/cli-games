const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Readable, Writable } = require('node:stream');
const game = require('../streetbiz/engine');
const { run } = require('../streetbiz');
function event(state, percent = 100) {
  return { title: 'A normal market day', situation: 'Customers visit the neighborhood.', customerComment: 'Fresh stock matters.', demand: state.business.products.map(p => ({ id: p.id, percent })) };
}
function ready(index = 0) { const s = game.start(index); s.event = event(s); return s; }
function plan(state, buy = 10) { return { items: state.business.products.map(p => ({ id: p.id, buy, price: p.marketPrice })), marketing: 0, limitations: [] }; }
const debrief = { outcome: 'Your trading run is complete.', pricing: 'Compare unit margins.', inventory: 'Avoid overstocking perishables.', cashFlow: 'Reserve overhead.', customers: 'Use demand clues.', planning: 'Plan tomorrow using today.', nextChallenge: 'Try a different mix.' };

test('every business balances its five-day ledger and preserves original states', () => {
  for (let i = 0; i < game.businesses.length; i++) {
    let state = game.start(i);
    for (let day = 1; day <= 5; day++) {
      state.event = event(state);
      const before = structuredClone(state);
      const next = game.openDay(state, plan(state), 'Start small to learn demand.');
      assert.deepEqual(state, before);
      const r = next.ledger.at(-1);
      assert.equal(r.closingCash, r.openingCash - r.purchaseCost - r.marketing - r.overhead + r.revenue);
      assert.equal(game.totals(next).profit, next.ledger.reduce((s, r) => s + r.profit, 0));
      assert.ok(next.cash >= 0);
      for (const sale of r.sales) assert.ok(sale.sold <= sale.available && sale.sold <= sale.demand);
      state = next;
    }
    assert.equal(state.day, 6);
    state.event = event(state);
    assert.throws(() => game.openDay(state, plan(state), ''), /before opening/);
  }
});
test('lemonade sales, daily spoilage, and profit use exact integer cents', () => {
  const state = ready(); const p = plan(state, 0); p.items[0].buy = 60;
  const next = game.openDay(state, p, 'Prepare for a busy day.');
  const r = next.ledger[0];
  assert.equal(r.sales[0].sold, 45);
  assert.equal(r.sales[0].wasted, 15);
  assert.equal(r.revenue, 6750);
  assert.equal(r.wasteCost, 600);
  assert.equal(r.profit, 3550);
  assert.equal(next.cash, 18550);
  assert.equal(next.inventory.length, 0);
});
test('grocery stock carries over and sells oldest first; expired milk is written off', () => {
  let s = ready(1); const p = plan(s, 30); p.items.find(i => i.id === 'bread').buy = 35;
  s = game.openDay(s, p, 'Buy stock for two days.');
  assert.equal(game.stock(s, 'rice'), 10); assert.equal(game.stock(s, 'milk'), 5);
  assert.equal(s.ledger[0].sales.find(i => i.id === 'bread').wasted, 5);
  s.event = event(s);
  const nextPlan = plan(s, 0); nextPlan.items.find(i => i.id === 'rice').buy = 20;
  nextPlan.items.find(i => i.id === 'milk').price *= 2;
  const next = game.openDay(s, nextPlan, 'Carry rice; test high milk pricing.');
  assert.equal(game.stock(next, 'rice'), 10);
  assert.equal(next.inventory.find(b => b.id === 'rice').expires, 8);
  assert.equal(game.stock(next, 'milk'), 0);
  assert.equal(next.ledger[1].wasteCost, 450);
  assert.equal(game.totals(next).profit, next.ledger.reduce((n, r) => n + r.profit, 0));
});
test('unaffordable, overcapacity, incomplete and invalid plans cannot change state', () => {
  const s = ready(); const before = structuredClone(s);
  for (const mutate of [
    p => p.marketing = 15000,
    p => p.items.forEach(i => i.buy = 100),
    p => p.items[0].id = 'not-a-product',
    p => p.items.pop(),
    p => p.items[0].buy = -1,
    p => p.items[0].price = 1.5,
    p => p.loan = 10000
  ]) {
    const p = plan(s); mutate(p);
    assert.throws(() => game.openDay(s, p, 'Invalid plan'));
    assert.deepEqual(s, before);
  }
  assert.throws(() => game.start(99));
});
test('price sensitivity and capped marketing follow published rules', () => {
  const s = ready(); const p = plan(s, 0);
  p.items[0].price *= 2;
  assert.equal(game.openDay(s, p, '').ledger[0].sales[0].demand, 0);
  p.items[0].price = s.business.products[0].marketPrice;
  p.marketing = 5000;
  const first = game.openDay(s, p, '').ledger[0].sales[0].demand;
  p.marketing = 10000;
  assert.equal(game.openDay(s, p, '').ledger[0].sales[0].demand, first);
  assert.equal(first, Math.floor(45 * 1.5));
});
test('LLM event and plan validation reject contradictions without mutation', async () => {
  const s = game.start(0); const before = structuredClone(s);
  const invalidEvent = event(s); invalidEvent.demand[0].id = 'unknown';
  await assert.rejects(game.generateEvent({ chat: async () => invalidEvent }, 'local', s));
  assert.deepEqual(s, before);
  const generated = await game.generateEvent({ chat: async () => event(s) }, 'local', s);
  const invalidPlan = plan(generated); invalidPlan.marketing = 100000;
  await assert.rejects(game.interpret({ chat: async () => invalidPlan }, 'local', generated, 'Spend too much.'));
  assert.equal(generated.cash, s.cash);
});
function mockAI({ failOnce = false } = {}) {
  let failed = false;
  return { models: async () => ['local'], chat: async (model, schema, instructions, data) => {
    if (schema.properties.customerComment) return event(data);
    if (schema.properties.items) {
      if (failOnce && !failed) { failed = true; throw new Error('Temporary model failure'); }
      return plan(data.state);
    }
    if (schema.properties.answer) return { answer: 'Reserve cash for overhead.' };
    return debrief;
  } };
}
async function cli(lines, options = {}) {
  let text = '';
  const input = Readable.from([lines.join('\n') + '\n']);
  const output = new Writable({ write(c, e, cb) { text += c; cb(); } });
  if (options.tty) { input.isTTY = true; output.isTTY = true; }
  const ok = await run({ input, output, args: ['--model', 'local'], ai: mockAI(options) });
  return { text, ok };
}
test('CLI completes five days, mentor advice, finance views and debrief with plain piped output', async () => {
  for (let i = 0; i < game.businesses.length; i++) {
    // Exercise every menu entry, including two-digit selections and range errors.
    const lines = [String(game.businesses.length + 1), String(i + 1), '/ask How much should I reserve?', '/stock', '/status', '/ledger', '/clear'];
    for (let day = 1; day <= 5; day++) lines.push('Buy 10 of each product at reference prices.', 'o');
    lines.push('/quit');
    const { text, ok } = await cli(lines);
    assert.equal(ok, true);
    assert.ok(text.includes(`Choose a number from 1 to ${game.businesses.length}.`));
    assert.ok(text.includes(`DAY 5 RESULTS: ${game.businesses[i].name}`));
    assert.match(text, /BUSINESS MENTOR/);
    assert.match(text, /Completed 5\/5 days/);
    assert.match(text, /BUSINESS DEBRIEF/);
    assert.doesNotMatch(text, /\x1b|Press Enter when/);
  }
});
test('CLI retries failures, allows editing before purchase, and exits on EOF', async () => {
  const { text, ok } = await cli(['1', 'Buy ten units.', 'r', 'e', 'Try another plan.', 'o', '/finish', '/quit'], { failOnce: true });
  assert.equal(ok, true);
  assert.match(text, /Temporary model failure/);
  assert.match(text, /DAY 1 RESULTS/);
  assert.doesNotMatch(text, /DAY 2 RESULTS/);
  assert.match(text, /Completed 1\/5 days/);
  const eof = await cli(['1']);
  assert.match(eof.text, /Thanks for playing StreetBiz/);
});
test('interactive screens clear and keep results and feedback visible until Enter', async () => {
  const previous = process.env.TERM; process.env.TERM = 'xterm';
  try {
    const { text } = await cli(['1', 'Buy ten units.', 'o', '', '/finish', '', '/quit'], { tty: true });
    const screens = text.split('\x1b[2J\x1b[H');
    assert.ok(screens.length >= 6);
    assert.ok(screens.some(s => s.includes('DAY 1 RESULTS') && s.includes('Press Enter when you have read today')));
    assert.ok(screens.some(s => s.includes('BUSINESS DEBRIEF') && s.includes('Press Enter when you have read your feedback')));
  } finally { if (previous === undefined) delete process.env.TERM; else process.env.TERM = previous; }
});
