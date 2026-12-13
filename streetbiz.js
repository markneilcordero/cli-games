#!/usr/bin/env node
const { terminal } = require('./mindquest');
const { client } = require('./mindquest/ollama');
const game = require('./streetbiz/engine');
const { money } = game;
const help = 'Write a daily plan, for example: Buy 40 lemonade cups, price them at 1.50 credits, and spend 2 credits on marketing.\nReview the quantities and prices before opening. Unspecified details become proposed defaults.\n/ask QUESTION talks to your business mentor. /stock shows products and shelf life.\n/status shows finances. /ledger shows daily accounts. /clear refreshes the dashboard.\n/finish ends the run for feedback. /back chooses another business. /quit exits.';
function finances(ui, state) {
  const t = game.totals(state);
  ui.section('Finances / credits');
  ui.fields([
    ['Cash', `${money(state.cash)} credits`], ['Inventory at cost', money(t.inventoryValue)],
    ['Profit so far', money(t.profit)], ['Revenue', money(t.revenue)],
    ['Daily overhead', money(state.business.overhead)],
    ['Storage', `${state.inventory.reduce((s, b) => s + b.quantity, 0)}/${state.business.capacity} units`]
  ]);
}
function inventory(ui, state) {
  for (const p of state.business.products) {
    const batches = state.inventory.filter(b => b.id === p.id).map(b => `${b.quantity} expire after day ${b.expires}`).join('; ');
    ui.section(`${p.name} [${p.id}]`);
    ui.fields([['Stock', `${game.stock(state, p.id)} units`], ['Unit cost', money(p.cost)], ['Reference price', money(p.marketPrice)], ['Shelf life', `${p.shelfLife} day(s)`]]);
    if (batches) ui.fields([['Batches', batches]]);
  }
}
function dashboard(ui, state) {
  ui.clear();
  ui.heading(state.business.name, `STREETBIZ / Day ${Math.min(state.day, state.days)}/${state.days}`);
  ui.say(state.business.setting);
  finances(ui, state);
  if (state.event) {
    ui.section(`TODAY: ${state.event.title}`);
    ui.say(state.event.situation);
    ui.fields([['Customer', `"${state.event.customerComment}"`]]);
    ui.section('Demand conditions');
    ui.fields(state.event.demand.map(d => [state.business.products.find(p => p.id === d.id).name, `${d.percent}%`]));
  }
  ui.section('PRODUCTS / credits per unit');
  inventory(ui, state);
  ui.hint('Write your plan, or use /ask, /stock, /ledger, /help, /finish.');
}
function dayReport(ui, state) {
  const r = state.ledger.at(-1);
  ui.clear(); ui.heading(`DAY ${r.day} RESULTS: ${state.business.name}`);
  for (const sale of r.sales) {
    const p = state.business.products.find(p => p.id === sale.id);
    ui.section(p.name);
    ui.fields([['Sold', `${sale.sold}/${sale.available} at ${money(sale.price)} each`], ['Potential demand', sale.demand], ['Unmet', sale.lostSales], ['Spoiled', sale.wasted]]);
  }
  ui.section('Daily accounts / credits');
  ui.fields([['Revenue', money(r.revenue)], ['Cost of units sold', money(r.costOfGoods)], ['Spoilage at cost', money(r.wasteCost)], ['Marketing', money(r.marketing)], ['Overhead', money(r.overhead)], ['DAY PROFIT', `${money(r.profit)} credits`]]);
  ui.section('Cash movement / credits');
  ui.fields([['Opening cash', money(r.openingCash)], ['Purchases', `-${money(r.purchaseCost)}`], ['Marketing', `-${money(r.marketing)}`], ['Overhead', `-${money(r.overhead)}`], ['Sales', `+${money(r.revenue)}`], ['Closing cash', money(r.closingCash)]]);
  ui.say('\nUnsold, unexpired stock carries into tomorrow. Profit and cash changes differ when stock is carried.');
}
async function run({ input = process.stdin, output = process.stdout, args = process.argv.slice(2), ai, signal } = {}) {
  const ui = terminal(input, output);
  try {
    if (args.includes('--help')) { ui.say('StreetBiz: a five-day local Ollama business simulation.\nnode streetbiz.js [--model INSTALLED_MODEL]\n' + help); return; }
    let model = process.env.OLLAMA_MODEL || '';
    for (let i = 0; i < args.length; i++) {
      if (args[i] !== '--model' || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: node streetbiz.js [--model INSTALLED_MODEL]');
      model = args[++i];
    }
    ai ||= client({ signal });
    ui.heading('STREETBIZ', 'Your business. Five days. Every decision counts.');
    ui.say('Run a small local business for five days.\nPlan stock, prices, and marketing in your own words.\nAll amounts are fictional credits.');
    ui.hint('/quit exits at any prompt. Local model responses may take up to three minutes.');
    async function chooseModel() {
      while (true) {
        let models;
        try {
          models = await ai.models();
          if (!models.length) throw new Error('No local chat models found. Install one in Ollama first.');
        } catch (error) {
          if (signal?.aborted) throw error;
          ui.say(error.message);
          await ui.ask('Start Ollama or install a model, then press Enter to retry.');
          continue;
        }
        ui.clear(); ui.heading('Choose a model', 'STREETBIZ / SETUP');
        ui.section('Installed local models');
        ui.say(models.map((m, i) => `  ${i + 1}. ${m}`).join('\n'));
        while (true) {
          const choice = await ui.ask('Select a model number:');
          if (/^\d+$/.test(choice) && models[Number(choice) - 1]) return models[Number(choice) - 1];
          ui.say('Choose a listed model number.');
        }
      }
    }
    async function attempt(label, task) {
      while (true) {
        ui.say(`\n${label} (${model})...`);
        try { return await task(); }
        catch (error) {
          if (signal?.aborted) throw error;
          ui.say(error.message);
          while (true) {
            const answer = (await ui.ask('[r]etry, change [m]odel, or /back to cancel this request:')).toLowerCase();
            if (answer === '/back') return null;
            if (answer === 'm') { model = await chooseModel(); break; }
            if (answer === 'r' || answer === '') break;
          }
        }
      }
    }
    async function customBusiness() {
      async function askBudget(current = null) {
        while (true) {
          const value = await ui.ask(`Starting budget in credits [${current === null ? 'Ollama proposes' : money(current)}]; Enter keeps this, auto lets Ollama propose, /back cancels:`);
          if (value === '/back') return '/back';
          if (!value) return current;
          if (value.toLowerCase() === 'auto') return null;
          try { return game.parseBudget(value); } catch (error) { ui.say(error.message); }
        }
      }
      ui.clear();
      ui.heading('CREATE YOUR OWN BUSINESS', 'STREETBIZ / SETUP');
      ui.say('Describe its name, location, and products. Set an exact starting budget in the next prompt, or leave it to Ollama.\nThis game supports shops and stalls selling 1-4 products.');
      ui.hint('/back returns to the menu.');
      let description = await ui.ask('What business would you like to run?');
      if (description === '/back') return null;
      let budget = await askBudget();
      if (budget === '/back') return null;
      while (true) {
        if (!description) {
          description = await ui.ask('Enter a business description, or /back:');
          if (description === '/back') return null;
          continue;
        }
        const definition = await attempt('Creating your custom business', () => game.generateBusiness(ai, model, description, budget));
        if (!definition) return null;
        const proposed = game.startBusiness(definition);
        ui.clear(); ui.heading('CUSTOM BUSINESS PREVIEW', definition.name);
        ui.say(definition.setting);
        finances(ui, proposed); inventory(ui, proposed);
        ui.section('Typical daily demand');
        ui.fields(definition.products.map(p => [p.name, `${p.baseDemand} units`]));
        ui.say('\nStarting stock is empty. Reference prices include a margin to make covering overhead possible; profit is not guaranteed. Review the proposed setup before playing.');
        while (true) {
          const answer = (await ui.ask('[p]lay, [e]dit description, [r]egenerate, or /back:')).toLowerCase();
          if (answer === '/back') return null;
          if (answer === 'p' || answer === 'play') return proposed;
          if (answer === 'r' || answer === 'regenerate') break;
          if (answer === 'e' || answer === 'edit') {
            ui.say('Current description: ' + description);
            const edited = await ui.ask('Enter the revised description (Enter keeps current), or /back:');
            if (edited === '/back') return null;
            description = edited || description;
            budget = await askBudget(budget);
            if (budget === '/back') return null;
            break;
          }
          ui.say('Choose play, edit, regenerate, or /back.');
        }
      }
    }
    if (model) {
      const models = await attempt('Checking installed models', () => ai.models());
      if (!models) return;
      if (!models.includes(model)) { ui.say('That model is not installed locally.'); model = await chooseModel(); }
    } else model = await chooseModel();
    let notice = '';
    while (true) {
      const optionCount = game.businesses.length + 1;
      ui.clear(); ui.heading('Choose your business', `STREETBIZ / MODEL: ${model}`);
      ui.say(game.businesses.map((b, i) => `  ${i + 1}. ${b.name}\n      Starting cash: ${money(b.cash)} credits`).join('\n\n') + `\n\n  ${optionCount}. Create your own business`);
      ui.hint('/model changes your model | /quit exits');
      if (notice) { ui.say(notice); notice = ''; }
      const choice = await ui.ask('Business number, or /model to change models:');
      if (choice === '/model') { model = await chooseModel(); continue; }
      const selection = /^\d+$/.test(choice) ? Number(choice) - 1 : -1;
      if (!Number.isSafeInteger(selection) || selection < 0 || selection >= optionCount) { notice = `Choose a number from 1 to ${optionCount}.`; continue; }
      let state = selection === game.businesses.length ? await customBusiness() : game.start(selection);
      if (!state) continue;
      let abandoned = false, finished = false;
      while (state.day <= state.days && state.cash >= state.business.overhead && !finished) {
        const today = await attempt(`Preparing day ${state.day}`, () => game.generateEvent(ai, model, state));
        if (!today) { abandoned = true; break; }
        state = today;
        dashboard(ui, state);
        let opened = false;
        while (!opened && !abandoned && !finished) {
          const answer = await ui.ask('What is your plan for today?');
          if (!answer) continue;
          if (answer === '/back') { abandoned = true; break; }
          if (answer === '/finish') { finished = true; break; }
          if (answer === '/clear') { dashboard(ui, state); continue; }
          if (['/help', '/status', '/stock', '/ledger'].includes(answer)) {
            ui.clear();
            if (answer === '/help') { ui.heading('How to play'); ui.say(help); }
            if (answer === '/status') finances(ui, state);
            if (answer === '/stock') inventory(ui, state);
            if (answer === '/ledger') {
              ui.heading('Daily ledger', 'STREETBIZ / CREDITS');
              if (!state.ledger.length) ui.say('No trading days completed yet.');
              for (const r of state.ledger) {
                ui.section(`Day ${r.day}`);
                ui.fields([['Sales', money(r.revenue)], ['Profit', money(r.profit)], ['Closing cash', money(r.closingCash)]]);
              }
            }
            continue;
          }
          if (answer.startsWith('/ask ')) {
            const advice = await attempt('Asking your mentor', () => game.ask(ai, model, state, answer.slice(5)));
            if (advice) { ui.clear(); ui.heading('BUSINESS MENTOR'); ui.say(advice); ui.hint('Advice only. Nothing has been purchased or changed.'); }
            continue;
          }
          if (answer.startsWith('/')) { ui.say('Unknown or empty command. Use /help.'); continue; }
          const plan = await attempt('Interpreting your plan', () => game.interpret(ai, model, state, answer));
          if (!plan) { dashboard(ui, state); continue; }
          ui.clear(); ui.heading('REVIEW YOUR DAILY PLAN', `${state.business.name} / Day ${state.day}`);
          for (const limitation of plan.limitations) ui.say('Not included: ' + limitation);
          for (const item of plan.items) {
            const p = state.business.products.find(p => p.id === item.id);
            ui.section(p.name);
            ui.fields([['Buy', `${item.buy} additional units`], ['Purchase cost', money(item.buy * p.cost)], ['Sell at', `${money(item.price)} each`]]);
          }
          const costs = game.checkPlan(state, plan);
          ui.section('Budget check / credits');
          ui.fields([['Purchases', money(costs.purchaseCost)], ['Marketing', money(plan.marketing)], ['Overhead', money(state.business.overhead)], ['Cash before sales', `${money(state.cash - costs.totalCost)} credits`]]);
          ui.hint('Existing stock is also offered at these prices. Nothing is spent until you open.');
          while (true) {
            const confirm = (await ui.ask('[o]pen for the day, [e]dit your plan, /finish, or /back:')).toLowerCase();
            if (confirm === '/back') { abandoned = true; break; }
            if (confirm === '/finish') { finished = true; break; }
            if (confirm === 'e' || confirm === 'edit') { dashboard(ui, state); break; }
            if (confirm === 'o' || confirm === 'open') {
              state = game.openDay(state, plan, answer); opened = true;
              dayReport(ui, state);
              await ui.pause('Press Enter when you have read today\'s results.');
              break;
            }
            ui.say('Choose open or edit; press /quit to exit.');
          }
        }
      }
      if (abandoned) continue;
      ui.clear(); ui.heading('YOUR BUSINESS RESULTS', state.business.name); finances(ui, state);
      if (state.day <= state.days && state.cash < state.business.overhead) ui.say('\nTrading ended: cash cannot cover another day of overhead.');
      ui.say(`\nCompleted ${state.ledger.length}/${state.days} days. Remaining stock is valued at purchase cost, not guaranteed resale value.`);
      const feedback = await attempt('Reviewing your business decisions', () => game.review(ai, model, state));
      if (feedback) {
        ui.clear(); ui.heading('BUSINESS DEBRIEF', state.business.name); finances(ui, state);
        for (const [key, label] of [['outcome', 'Outcome'], ['pricing', 'Pricing and margins'], ['inventory', 'Stock and waste'], ['cashFlow', 'Cash flow'], ['customers', 'Customer needs'], ['planning', 'Planning and risk'], ['nextChallenge', 'Try next time']]) { ui.section(label); ui.say(feedback[key]); }
        await ui.pause('Press Enter when you have read your feedback to choose another business.');
      }
    }
  } catch (error) {
    if (error.message === 'EXIT' || signal?.aborted) ui.say('\nThanks for playing StreetBiz.');
    else { ui.say('StreetBiz: ' + error.message); return false; }
  } finally { ui.close(); }
  return true;
}
if (require.main === module) {
  const controller = new AbortController();
  const stop = () => { controller.abort(); process.stdin.destroy(); };
  process.once('SIGINT', stop);
  run({ signal: controller.signal }).then(ok => { process.removeListener('SIGINT', stop); if (ok === false) process.exitCode = 1; });
}
module.exports = { run };
