const { validate } = require('../mindquest/protocol');
const text = { type: 'string', minLength: 1, maxLength: 900 };
const integer = (minimum, maximum) => ({ type: 'integer', minimum, maximum });
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const array = (items, minItems, maxItems) => ({ type: 'array', items, minItems, maxItems });
const product = (id, name, cost, marketPrice, baseDemand, shelfLife) => ({ id, name, cost, marketPrice, baseDemand, shelfLife });
const businesses = [
  { name: 'Lemonade stand', setting: 'A sidewalk stand near a neighborhood park', cash: 15000, overhead: 800, capacity: 100, products: [product('lemonade', 'Lemonade cups', 40, 150, 45, 1), product('iced-tea', 'Iced tea cups', 35, 120, 25, 1)] },
  { name: 'Neighborhood grocery', setting: 'A small corner shop serving local families', cash: 30000, overhead: 1500, capacity: 160, products: [product('rice', 'Rice bags', 100, 180, 20, 7), product('milk', 'Milk cartons', 90, 160, 25, 2), product('bread', 'Bread loaves', 60, 120, 30, 1)] },
  { name: 'Fruit stall', setting: 'A fresh fruit stall at an outdoor market', cash: 20000, overhead: 1000, capacity: 130, products: [product('bananas', 'Banana bunches', 60, 130, 30, 2), product('mangoes', 'Mango bags', 100, 200, 20, 2), product('apples', 'Apple bags', 90, 170, 25, 3)] },
  { name: 'Street snack cart', setting: 'A food cart beside a busy transport stop', cash: 20000, overhead: 1200, capacity: 120, products: [product('sandwich', 'Sandwiches', 90, 220, 30, 1), product('snack', 'Snack packs', 40, 100, 35, 3)] },
  { name: 'Flower stand', setting: 'An outdoor flower stand near a town square', cash: 25000, overhead: 1000, capacity: 90, products: [product('bouquet', 'Small bouquets', 200, 450, 20, 2), product('single-flower', 'Single flowers', 50, 130, 30, 2)] },
  { name: 'Coffee cart', setting: 'A morning coffee cart outside a commuter station', cash: 22000, overhead: 1200, capacity: 100, products: [product('coffee', 'Coffee cups', 70, 250, 40, 1), product('hot-chocolate', 'Hot chocolate cups', 90, 280, 20, 1)] },
  { name: 'Bakery stall', setting: 'A fresh bakery stall at a neighborhood morning market', cash: 20000, overhead: 1100, capacity: 120, products: [product('bread-rolls', 'Bread roll packs', 60, 150, 35, 1), product('muffins', 'Muffins', 80, 180, 25, 2), product('cookies', 'Cookie bags', 70, 150, 20, 4)] },
  { name: 'Vegetable stall', setting: 'A roadside vegetable stall serving home cooks', cash: 18000, overhead: 800, capacity: 150, products: [product('tomatoes', 'Tomato bags', 80, 160, 30, 2), product('carrots', 'Carrot bags', 60, 130, 25, 4), product('leafy-greens', 'Leafy green bunches', 40, 100, 30, 1)] },
  { name: 'Barbecue stand', setting: 'An evening barbecue stand beside a community plaza', cash: 25000, overhead: 1500, capacity: 110, products: [product('skewers', 'Grilled skewer portions', 120, 280, 35, 1), product('grilled-corn', 'Grilled corn', 70, 180, 25, 1), product('rice-meals', 'Barbecue rice meals', 200, 400, 20, 1)] },
  { name: 'Ice cream cart', setting: 'A frozen treat cart near a playground and walking trail', cash: 22000, overhead: 1200, capacity: 100, products: [product('ice-cream', 'Ice cream cups', 90, 240, 30, 1), product('fruit-pops', 'Fruit ice pops', 50, 140, 35, 1)] },
  { name: 'Bottled drinks kiosk', setting: 'A small drinks kiosk beside a busy outdoor sports court', cash: 16000, overhead: 600, capacity: 150, products: [product('water', 'Water bottles', 40, 100, 40, 30), product('juice', 'Juice bottles', 80, 170, 25, 7), product('sports-drink', 'Sports drink bottles', 110, 220, 20, 30)] },
  { name: 'Egg and dairy stall', setting: 'A neighborhood market stall selling everyday breakfast supplies', cash: 24000, overhead: 900, capacity: 120, products: [product('egg-cartons', 'Egg cartons', 180, 280, 25, 7), product('yogurt', 'Yogurt cups', 70, 150, 25, 3), product('cheese', 'Cheese packs', 140, 250, 15, 5)] },
  { name: 'Fresh fish stall', setting: 'An early morning fish stall at a local wet market', cash: 30000, overhead: 1600, capacity: 90, products: [product('fish', 'Fresh fish portions', 300, 520, 25, 1), product('shrimp', 'Shrimp packs', 350, 600, 18, 1), product('dried-fish', 'Dried fish bags', 120, 240, 20, 7)] },
  { name: 'Oil-based perfume shop', setting: 'A small perfume shop at a neighborhood shopping strip selling finished oil-based, alcohol-free fragrances. Customers compare scent preferences, bottle sizes and gift options. Unit costs include perfume oil, bottles, labels and packaging; stock lifetimes are simplified game inventory windows.', cash: 35000, overhead: 1200, capacity: 80, products: [product('fresh-roll-on', 'Fresh floral perfume oil roll-ons (10 ml)', 300, 700, 20, 30), product('amber-roll-on', 'Warm amber perfume oil roll-ons (10 ml)', 350, 800, 15, 30), product('perfume-oil-bottle', 'Perfume oil bottles (30 ml)', 700, 1500, 10, 30), product('discovery-gift-set', 'Perfume oil discovery gift sets (3 x 3 ml)', 500, 1200, 12, 30)] }
];
const shortText = { type: 'string', minLength: 1, maxLength: 80 };
const businessSchema = object({ name: shortText, setting: text, cash: integer(1000, 1000000), overhead: integer(100, 10000), capacity: integer(20, 200), products: array(object({ id: shortText, name: shortText, cost: integer(1, 10000), marketPrice: integer(2, 50000), baseDemand: integer(10, 80), shelfLife: integer(1, 30) }), 1, 4) });
const eventSchema = object({ title: text, situation: text, customerComment: text, demand: array(object({ id: text, percent: integer(50, 150) }), 1, 4) });
const planSchema = object({ items: array(object({ id: text, buy: integer(0, 200), price: integer(1, 100000) }), 1, 4), marketing: integer(0, 100000), limitations: array(text, 0, 3) });
const adviceSchema = object({ answer: text });
const reviewSchema = object({ outcome: text, pricing: text, inventory: text, cashFlow: text, customers: text, planning: text, nextChallenge: text });
const money = cents => (cents / 100).toFixed(2);
const stock = (state, id) => state.inventory.filter(b => b.id === id).reduce((sum, b) => sum + b.quantity, 0);
function start(index) {
  if (!businesses[index]) throw new Error('Choose an available business.');
  return startBusiness(businesses[index]);
}
function validateBusiness(business) {
  validate(business, businessSchema);
  const products = business.products;
  if (products.some(p => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.id)) || new Set(products.map(p => p.id)).size !== products.length || new Set(products.map(p => p.name.trim().toLowerCase())).size !== products.length) throw new Error('Business needs unique product names and lowercase product IDs. Regenerate or edit the description.');
  if (products.some(p => p.marketPrice <= p.cost)) throw new Error('Reference selling prices must exceed purchase costs. Regenerate or edit the description.');
  const starterCost = products.reduce((sum, p) => sum + 10 * p.cost, 0);
  if (business.capacity < products.length * 10 || business.cash < business.overhead * 5 + starterCost) throw new Error('Business needs space for 10 units of each product and starting cash for that stock plus five days of overhead. Regenerate or edit the description.');
  if (products.reduce((sum, p) => sum + p.baseDemand * (p.marketPrice - p.cost), 0) <= business.overhead) throw new Error('Reference demand must offer a chance to cover daily overhead. Regenerate or edit the description.');
  return business;
}
function startBusiness(definition) {
  const business = structuredClone(validateBusiness(definition));
  return { business, initialCash: business.cash, cash: business.cash, day: 1, days: 5, inventory: [], event: null, ledger: [] };
}
function parseBudget(value) {
  if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(value)) throw new Error('Use an amount from 10 to 10000 credits, with up to two decimal places.');
  const [whole, fraction = ''] = value.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (cents < 1000 || cents > 1000000) throw new Error('Starting budget must be from 10 to 10000 credits.');
  return cents;
}
async function generateBusiness(ai, model, description, budget = null) {
  if (typeof description !== 'string' || !description.trim() || description.length > 4000) throw new Error('Describe your business in 1-4000 characters.');
  if (budget !== null && (!Number.isInteger(budget) || budget < 1000 || budget > 1000000)) throw new Error('Starting budget must be from 10 to 10000 credits.');
  const generationSchema = structuredClone(businessSchema);
  if (budget !== null) {
    generationSchema.properties.cash = integer(budget, budget);
    // Reserve at most half the budget for five days of overhead, and half for
    // ten units of each of up to four products, even with a small local model.
    generationSchema.properties.overhead.maximum = Math.min(10000, Math.floor(budget / 10));
    generationSchema.properties.products.items.properties.cost.maximum = Math.min(10000, Math.floor(budget / 80));
    generationSchema.properties.capacity.minimum = 40;
  }
  const business = await ai.chat(model, generationSchema,
    'Create a fictional small retail business from the player description for a five-day simulation. Honor requested names, products, location and budget where feasible. Use 1-4 tangible ready-to-sell products, unique lowercase-hyphen product IDs, and realistic short names. All money fields are INTEGER CENTS: 100 cents = 1 credit. cost and marketPrice are per unit; marketPrice must exceed cost. capacity is total units across products, 20-200 and at least 10 times the product count. baseDemand is normal daily units, 10-80 per product. shelfLife is days from purchase including purchase day, 1-30. Starting cash must cover five days of overhead PLUS ten units of EVERY product. Sum of baseDemand * (marketPrice-cost) must exceed overhead. Prefer affordable, modest costs and overhead. No loans, services, hiring, recipes or equipment mechanics; represent prepared goods as complete units. The user reviews this setup before playing. Keep setting under 80 words.',
    { description, startingCashCents: budget, budgetInstruction: 'If startingCashCents is supplied, it overrides any budget mentioned in the description. Fit all costs and five days of overhead into that exact budget.' });
  validate(business, businessSchema);
  if (budget !== null) business.cash = budget;
  // Balance the proposed economy in code: small models often miss arithmetic
  // constraints even when the returned fields all match the JSON schema.
  const totalDemand = business.products.reduce((sum, p) => sum + p.baseDemand, 0);
  const margin = Math.floor(business.overhead / totalDemand) + 1;
  for (const p of business.products) p.marketPrice = Math.max(p.marketPrice, p.cost + margin);
  business.capacity = Math.max(business.capacity, business.products.length * 10);
  if (budget === null) business.cash = Math.max(business.cash, business.overhead * 5 + business.products.reduce((sum, p) => sum + 10 * p.cost, 0));
  return validateBusiness(business);
}
function context(state) {
  return { ...state, units: 'All money values are integer cents. Display amounts to the player in credits (100 cents = 1 credit). Prices are per unit. No loans, hiring, new products, discounts, upgrades, or supplier negotiation are implemented. Daily overhead is fixed. Only purchasing existing products, setting prices, and marketing can be enacted.', rules: 'Demand = floor(baseDemand * eventPercent/100 * max(0, 2 - price/marketPrice) * (1 + min(50, floor(marketingCents/100))/100)), capped at 200 units per product. Reference price is marketPrice. At twice reference price demand is zero. Marketing adds one percentage point per credit, capped at 50. Sales cannot exceed stock. Oldest stock sells first. Stock expires at the end of purchase day + shelfLife - 1. All purchases, marketing and overhead must be affordable before sales. Storage capacity applies before sales. Cash receives sales revenue; daily profit subtracts cost of units sold, spoiled stock, marketing and overhead. Unsold unexpired stock is valued at purchase cost.' };
}
function requireProducts(items, state) {
  const ids = state.business.products.map(p => p.id);
  if (items.length !== ids.length || new Set(items.map(i => i.id)).size !== ids.length || items.some(i => !ids.includes(i.id))) throw new Error('Model omitted or repeated a product. Retry without changing your business.');
}
async function generateEvent(ai, model, state) {
  const event = await ai.chat(model, eventSchema,
    'Create one concise fictional trading-day event for this small local business. Use weather, foot traffic, a nearby event, customer preferences, or competition. Do not change cash, costs, products, or stock. Set a demand percentage for EACH existing product ID between 50 and 150. Explain those demand shifts in the situation. Include a brief customer comment with a useful clue. No real-world financial advice. Total response under 180 words.', context(state));
  validate(event, eventSchema); requireProducts(event.demand, state);
  return { ...structuredClone(state), event };
}
async function interpret(ai, model, state, input) {
  if (typeof input !== 'string' || !input.trim() || input.length > 4000) throw new Error('Describe your plan in 1-4000 characters.');
  const plan = await ai.chat(model, planSchema,
    'Interpret the player\'s daily business plan into purchases, unit selling prices, and marketing spend. Money fields MUST be integer cents; 1 credit = 100 cents. Include EACH existing product ID exactly once. buy is ADDITIONAL units, not target inventory. Honor explicit amounts and prices. If unstated, propose modest quantities within capacity and affordability, prior prices (or marketPrice on day one), and zero marketing. Leave room for daily overhead. No new products, staff, loans, upgrades, or cost changes. limitations must list only requested actions that this game cannot support, with no financial calculations or claims of execution; otherwise use an empty array. The player will review and confirm before execution.',
    { state: context(state), playerPlan: input });
  validate(plan, planSchema); checkPlan(state, plan);
  return plan;
}
function checkPlan(state, plan) {
  validate(plan, planSchema); requireProducts(plan.items, state);
  const purchaseCost = plan.items.reduce((sum, i) => sum + state.business.products.find(p => p.id === i.id).cost * i.buy, 0);
  const units = state.inventory.reduce((sum, b) => sum + b.quantity, 0) + plan.items.reduce((sum, i) => sum + i.buy, 0);
  if (units > state.business.capacity) throw new Error(`That plan exceeds storage capacity (${state.business.capacity} units). Buy less or sell existing stock first.`);
  if (purchaseCost + plan.marketing + state.business.overhead > state.cash) throw new Error('Not enough cash for purchases, marketing, and daily overhead. Reduce your plan.');
  return { purchaseCost, totalCost: purchaseCost + plan.marketing + state.business.overhead };
}
function openDay(state, plan, reasoning) {
  if (!state.event || state.day > state.days) throw new Error('Generate today\'s event before opening.');
  validate(state.event, eventSchema); requireProducts(state.event.demand, state);
  const { purchaseCost, totalCost } = checkPlan(state, plan);
  const next = structuredClone(state);
  const report = { day: state.day, event: state.event, reasoning, plan: structuredClone(plan), openingCash: state.cash, purchaseCost, marketing: plan.marketing, overhead: state.business.overhead, revenue: 0, costOfGoods: 0, wasteCost: 0, sales: [] };
  next.cash -= totalCost;
  for (const p of state.business.products) {
    const item = plan.items.find(i => i.id === p.id);
    if (item.buy) next.inventory.push({ id: p.id, quantity: item.buy, expires: state.day + p.shelfLife - 1 });
    // Fixed rules make sales reproducible: events, price, and capped marketing affect demand.
    const eventPercent = state.event.demand.find(d => d.id === p.id).percent;
    const boost = Math.min(50, Math.floor(plan.marketing / 100));
    const priceFactor = Math.max(0, Math.min(200, 200 - 100 * item.price / p.marketPrice));
    const demand = Math.min(200, Math.floor(p.baseDemand * eventPercent * priceFactor * (100 + boost) / 1000000));
    const available = stock(next, p.id);
    const sold = Math.min(available, demand);
    let remaining = sold;
    next.inventory.sort((a, b) => a.expires - b.expires);
    for (const batch of next.inventory) {
      if (batch.id !== p.id || !remaining) continue;
      const quantity = Math.min(batch.quantity, remaining);
      batch.quantity -= quantity; remaining -= quantity;
    }
    report.revenue += sold * item.price;
    report.costOfGoods += sold * p.cost;
    report.sales.push({ id: p.id, price: item.price, demand, available, sold, lostSales: demand - sold, wasted: 0 });
  }
  for (const batch of next.inventory) {
    if (batch.expires <= state.day) {
      const p = state.business.products.find(p => p.id === batch.id);
      report.wasteCost += batch.quantity * p.cost;
      report.sales.find(s => s.id === batch.id).wasted += batch.quantity;
      batch.quantity = 0;
    }
  }
  next.inventory = next.inventory.filter(b => b.quantity > 0);
  next.cash += report.revenue;
  report.profit = report.revenue - report.costOfGoods - report.wasteCost - report.marketing - report.overhead;
  report.closingCash = next.cash;
  next.ledger.push(report);
  next.day++; next.event = null;
  return next;
}
function totals(state) {
  const inventoryValue = state.inventory.reduce((sum, b) => sum + b.quantity * state.business.products.find(p => p.id === b.id).cost, 0);
  return { inventoryValue, netWorth: state.cash + inventoryValue, profit: state.cash + inventoryValue - state.initialCash, revenue: state.ledger.reduce((sum, d) => sum + d.revenue, 0), wasteCost: state.ledger.reduce((sum, d) => sum + d.wasteCost, 0) };
}
async function ask(ai, model, state, question) {
  const answer = await ai.chat(model, adviceSchema,
    'Act as a concise small-business simulation mentor. Answer the question using the current game state and actual rules. All raw money numbers are cents: convert to credits when explaining. Advice does not spend cash or advance the day. Distinguish hypotheses from facts, explain tradeoffs, and do not promise sales or enact unsupported mechanics. Under 150 words.', { state: context(state), question });
  return validate(answer, adviceSchema).answer;
}
async function review(ai, model, state) {
  const result = await ai.chat(model, reviewSchema,
    'Debrief this fictional small-business simulation. Use the actual ledger and decisions, with money converted from cents to credits. Discuss pricing and margins, inventory and spoilage, cash flow versus profit, customer clues, and planning. Give specific improvements with tradeoffs. Do not invent sales, expenses, choices, or personality scores. If no days were played say there is insufficient evidence to assess decisions. Inventory is valued at cost, not guaranteed resale proceeds. Keep the whole response under 400 words.', { state: context(state), totals: totals(state) });
  return validate(result, reviewSchema);
}
module.exports = { businesses, businessSchema, validateBusiness, generateBusiness, parseBudget, startBusiness, start, stock, money, eventSchema, planSchema, reviewSchema, generateEvent, interpret, checkPlan, openDay, totals, ask, review };
