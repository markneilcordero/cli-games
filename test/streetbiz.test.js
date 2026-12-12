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
    if (schema.properties.products) return customDefinition();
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
  const ok = await run({ input, output, args: ['--model', 'local'], ai: options.ai || mockAI(options) });
  return { text, ok };
}
test('CLI completes five days, mentor advice, finance views and debrief with plain piped output', async () => {
  for (let i = 0; i < game.businesses.length; i++) {
    // Exercise every menu entry, including two-digit selections and range errors.
    const lines = [String(game.businesses.length + 2), String(i + 1), '/ask How much should I reserve?', '/stock', '/status', '/ledger', '/clear'];
    for (let day = 1; day <= 5; day++) lines.push('Buy 10 of each product at reference prices.', 'o');
    lines.push('/quit');
    const { text, ok } = await cli(lines);
    assert.equal(ok, true);
    assert.ok(text.includes(`Choose a number from 1 to ${game.businesses.length + 1}.`));
    assert.ok(text.includes(`DAY 5 RESULTS: ${game.businesses[i].name}`));
    assert.match(text, /BUSINESS MENTOR/);
    assert.match(text, /Completed 5\/5 days/);
    assert.match(text, /BUSINESS DEBRIEF/);
    assert.doesNotMatch(text, /\x1b|Press Enter when/);
  }
});

function customDefinition() {
  return { name: 'Weekend plant stall', setting: 'A plant stall beside the weekend market.', cash: 20000, overhead: 800, capacity: 100, products: [
    { id: 'herb-pot', name: 'Herb pots', cost: 100, marketPrice: 250, baseDemand: 20, shelfLife: 30 },
    { id: 'seed-pack', name: 'Seed packs', cost: 50, marketPrice: 120, baseDemand: 30, shelfLife: 30 }
  ] };
}
test('custom setups reject invalid products, margins, budgets and capacity', () => {
  assert.deepEqual(game.validateBusiness(customDefinition()), customDefinition());
  for (const mutate of [
    b => b.products[1].id = b.products[0].id,
    b => b.products[1].name = b.products[0].name.toUpperCase(),
    b => b.products[0].id = 'Not a usable ID',
    b => b.products[0].marketPrice = b.products[0].cost,
    b => b.products[0].shelfLife = 0,
    b => b.cash = 1000,
    b => { b.products.push({ ...b.products[0], id: 'third', name: 'Third product' }); b.capacity = 20; },
    b => { b.products.forEach(p => p.marketPrice = p.cost + 1); },
    b => b.loan = 10000
  ]) {
    const definition = customDefinition(); mutate(definition);
    assert.throws(() => game.startBusiness(definition));
  }
});
test('custom definitions run through the same five-day accounting without modifying the setup', () => {
  const definition = customDefinition(); const before = structuredClone(definition);
  let state = game.startBusiness(definition);
  for (let day = 1; day <= 5; day++) {
    state.event = event(state);
    state = game.openDay(state, plan(state), 'Buy modestly to learn demand.');
    assert.equal(game.totals(state).profit, state.ledger.reduce((sum, r) => sum + r.profit, 0));
  }
  assert.equal(state.day, 6); assert.deepEqual(definition, before);
});
test('option 15 supports preview, regeneration, editing, and a full custom run', async () => {
  const descriptions = []; const fallback = mockAI();
  const ai = { ...fallback, chat: async (model, schema, instructions, data) => {
    if (schema.properties.products) { descriptions.push(data.description); return customDefinition(); }
    return fallback.chat(model, schema, instructions, data);
  } };
  const lines = ['15', 'A weekend plant stall.', '', 'r', 'e', 'A herb and seed stall near the park.', '', 'p'];
  for (let day = 1; day <= 5; day++) lines.push('Buy ten of each product.', 'o');
  lines.push('/quit');
  const { text, ok } = await cli(lines, { ai });
  assert.equal(ok, true);
  assert.deepEqual(descriptions, ['A weekend plant stall.', 'A weekend plant stall.', 'A herb and seed stall near the park.']);
  assert.match(text, /15\. Create your own business/);
  assert.doesNotMatch(text, /Household essentials stall/);
  assert.match(text, /CUSTOM BUSINESS PREVIEW/);
  assert.match(text, /DAY 5 RESULTS: Weekend plant stall/);
  assert.match(text, /Completed 5\/5 days/);
});
test('invalid custom generation can retry and preview cancellation never starts trading', async () => {
  let generations = 0, tradingCalls = 0;
  const fallback = mockAI();
  const ai = { ...fallback, chat: async (model, schema, instructions, data) => {
    if (schema.properties.products) {
      const business = customDefinition();
      if (++generations === 1) business.products[1].id = business.products[0].id;
      return business;
    }
    tradingCalls++;
    return fallback.chat(model, schema, instructions, data);
  } };
  const { text, ok } = await cli(['15', 'A plant stall', '', 'r', '/back', '/quit'], { ai });
  assert.equal(ok, true); assert.equal(generations, 2); assert.equal(tradingCalls, 0);
  assert.match(text, /unique product names/);
  assert.match(text, /CUSTOM BUSINESS PREVIEW/);
  const cancelled = await cli(['15', '/back', '/quit']);
  assert.doesNotMatch(cancelled.text, /Preparing day 1/);
});
test('custom budgets use exact cents and override model mistakes without bypassing affordability checks', async () => {
  assert.equal(game.parseBudget('200'), 20000);
  assert.equal(game.parseBudget('125.05'), 12505);
  for (const value of ['-10', '9.99', '10000.01', '1e3', '200.001', 'abc']) assert.throws(() => game.parseBudget(value));
  const ai = { chat: async () => ({ ...customDefinition(), cash: 15000 }) };
  const definition = await game.generateBusiness(ai, 'local', 'A plant stall', 20000);
  assert.equal(definition.cash, 20000);
  const weakEconomy = { ...customDefinition(), cash: 1000, capacity: 20 };
  weakEconomy.products.forEach(p => p.marketPrice = p.cost);
  const balanced = await game.generateBusiness({ chat: async () => weakEconomy }, 'local', 'A plant stall');
  assert.ok(balanced.cash >= balanced.overhead * 5 + balanced.products.reduce((sum, p) => sum + p.cost * 10, 0));
  assert.ok(balanced.products.reduce((sum, p) => sum + p.baseDemand * (p.marketPrice - p.cost), 0) > balanced.overhead);
  await assert.rejects(game.generateBusiness(ai, 'local', 'A plant stall', 1000), /starting cash/);
  const { text } = await cli(['15', 'A plant stall', 'bad', '200.05', 'p', '/finish', '/quit']);
  assert.match(text, /with up to two decimal places/);
  assert.match(text, /Cash: 200\.05 credits/);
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
