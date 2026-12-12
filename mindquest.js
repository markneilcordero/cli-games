#!/usr/bin/env node
const readline = require('node:readline');
const { client } = require('./mindquest/ollama');
const engine = require('./mindquest/engine');

// Strip terminal control sequences from model output and player text when displayed.
const clean = value => String(value).replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, '').replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '');
function terminal(input, output) {
  const interactive = Boolean(input.isTTY && output.isTTY && process.env.TERM !== 'dumb');
  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  const lines = rl[Symbol.asyncIterator]();
  function say(value = '') {
    const width = Math.max(40, Math.min(output.columns || 88, 100));
    for (const paragraph of clean(value).split('\n')) {
      let line = '';
      for (const word of paragraph.split(/\s+/)) {
        if (line && line.length + word.length + 1 > width) { output.write(line + '\n'); line = ''; }
        line += (line ? ' ' : '') + word;
      }
      output.write(line + '\n');
    }
  }
  return {
    say,
    clear() { if (interactive) output.write('\x1b[2J\x1b[H'); },
    async pause(prompt = 'Press Enter to continue.') { if (interactive) await this.ask(prompt); },
    async ask(prompt) {
      output.write('\n' + clean(prompt) + '\n> ');
      const item = await lines.next();
      if (item.done) throw new Error('EXIT');
      const value = item.value.trim();
      if (value === '/quit') throw new Error('EXIT');
      if (value.length > 4000) { say('Please use at most 4000 characters.'); return this.ask(prompt); }
      return value;
    },
    close() { rl.close(); }
  };
}
function briefing(ui, state) {
  const c = state.challenge;
  ui.say(`\n=== ${c.title} ===\n${c.briefing}\n\nGoal: ${c.goal}\n\nConstraints:\n${c.constraints.map(x => '- ' + x).join('\n')}`);
  status(ui, state);
}
function status(ui, state) {
  ui.say(`\nResources: ${state.resources.map(r => `${r.name}: ${r.amount} ${r.unit}`).join(' | ')}\nDecisions: ${state.decisions}/${state.maxDecisions} | Turns: ${state.history.length}/${state.maxTurns}`);
}
function currentScreen(ui, state) {
  ui.clear();
  const last = state.history.at(-1);
  if (!last) { briefing(ui, state); return; }
  ui.say(`\n=== ${state.challenge.title} ===\nGoal: ${state.challenge.goal}\n\nYour ${last.kind === 'act' ? 'decision' : 'question'}: ${last.input}\n\n${last.narrative}`);
  for (const id of last.evidenceIds) {
    const e = state.challenge.evidence.find(e => e.id === id);
    ui.say(`Evidence: ${e.topic}: ${e.finding}`);
  }
  for (const change of last.changes) ui.say(`${state.resources[change.resource].name}: ${change.delta} (${change.reason})`);
  status(ui, state);
  ui.say('\n/ask QUESTION | /act ACTION because REASON | /help');
}
const help = 'Type a question to investigate. Use /act ACTION because REASON to make a decision.\n/ask QUESTION also investigates. /evidence shows discoveries. /status shows resources.\n/brief repeats the situation. /clear redraws the current turn. /finish starts reflection.\n/back returns to setup. /quit exits.\nYou have 3 decisions and 10 total turns; investigation uses a turn but no resources.';

async function run({ input = process.stdin, output = process.stdout, args = process.argv.slice(2), ai, signal } = {}) {
  const ui = terminal(input, output);
  try {
    if (args.includes('--help')) {
      ui.say('MindQuest CLI — local Ollama thinking challenges\nnode mindquest.js [--model INSTALLED_MODEL]\nRequires Node.js 22+ and a running local Ollama server.\n' + help);
      return;
    }
    let model = process.env.OLLAMA_MODEL || '';
    for (let i = 0; i < args.length; i++) {
      if (args[i] !== '--model' || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: node mindquest.js [--model INSTALLED_MODEL]');
      model = args[++i];
    }
    ai ||= client({ signal });
    ui.say('\nMINDQUEST\nInvestigate. Decide. Explain. Reflect.\nPractice five thinking skills with your local Ollama model.\nModel feedback is guidance, not a measure of intelligence.\n/quit exits at any prompt. Requests can take up to three minutes.');
    async function chooseModel() {
      while (true) {
        try {
          const models = await ai.models();
          if (!models.length) throw new Error('No local models found. Install a chat model in Ollama first.');
          ui.clear();
          ui.say('\nInstalled local models:\n' + models.map((m, i) => `${i + 1}. ${m}`).join('\n'));
          while (true) {
            const answer = await ui.ask('Select a model number:');
            if (/^\d+$/.test(answer) && models[Number(answer) - 1]) return models[Number(answer) - 1];
            ui.say('Choose one of the listed numbers.');
          }
        } catch (error) {
          if (error.message === 'EXIT' || signal?.aborted) throw error;
          ui.say(error.message);
          await ui.ask('Start Ollama or install a local chat model, then press Enter to retry.');
        }
      }
    }
    async function attempt(label, task) {
      while (true) {
        ui.say(`\n${label} (${clean(model)})...`);
        try { return await task(); }
        catch (error) {
          if (signal?.aborted) throw error;
          ui.say(error.message);
          while (true) {
            const choice = (await ui.ask('[r]etry, change [m]odel, or /back:')).toLowerCase();
            if (choice === '/back') return null;
            if (choice === 'm') { model = await chooseModel(); break; }
            if (choice === 'r' || choice === '') break;
          }
        }
      }
    }
    if (model) {
      const models = await attempt('Checking installed models', () => ai.models());
      if (!models) return;
      if (!models.includes(model)) { ui.say('Configured model is not installed locally.'); model = await chooseModel(); }
    } else model = await chooseModel();

    let menuNotice = '';
    while (true) {
      ui.clear();
      ui.say('\nChoose a challenge:\n' + engine.themes.map((t, i) => `${i + 1}. ${t}`).join('\n'));
      if (menuNotice) { ui.say(menuNotice); menuNotice = ''; }
      const choice = await ui.ask('Challenge number, or /model to change models:');
      if (choice === '/model') { model = await chooseModel(); continue; }
      if (!/^[1-6]$/.test(choice)) { menuNotice = 'Choose a number from 1 to 6.'; continue; }
      let theme = engine.themes[Number(choice) - 1];
      if (choice === '6') {
        theme = await ui.ask('Describe your fictional situation:');
        if (theme === '/back') continue;
        if (!theme) { menuNotice = 'Enter a situation to generate.'; continue; }
      }
      let difficulty;
      while (true) {
        difficulty = (await ui.ask('Difficulty: easy, medium, hard [medium]:')).toLowerCase() || 'medium';
        if (['easy', 'medium', 'hard', '/back'].includes(difficulty)) break;
        ui.say('Choose easy, medium, or hard.');
      }
      if (difficulty === '/back') continue;
      const challenge = await attempt('Generating a fixed challenge', () => engine.generate(ai, model, theme, difficulty));
      if (!challenge) continue;
      let state = engine.start(challenge, difficulty);
      ui.clear();
      briefing(ui, state);
      ui.say('\n' + help);
      let abandoned = false;
      while (state.decisions < state.maxDecisions && state.history.length < state.maxTurns) {
        const answer = await ui.ask('What do you investigate or do?');
        if (!answer) continue;
        if (answer === '/back') { abandoned = true; break; }
        if (answer === '/finish') break;
        if (answer === '/clear') { currentScreen(ui, state); continue; }
        if (answer === '/help') { ui.clear(); ui.say(help); continue; }
        if (answer === '/status') { ui.clear(); status(ui, state); continue; }
        if (answer === '/brief') { ui.clear(); briefing(ui, state); continue; }
        if (answer === '/evidence') {
          ui.clear();
          ui.say(state.revealed.length ? state.challenge.evidence.filter(e => state.revealed.includes(e.id)).map(e => `- ${e.topic}: ${e.finding}`).join('\n') : 'No evidence discovered yet. Ask a specific question.');
          continue;
        }
        if (answer.startsWith('/') && !/^\/(act|ask)\s+\S/.test(answer)) { ui.say('Unknown or empty command. Type /help.'); continue; }
        const kind = answer.startsWith('/act ') ? 'act' : 'ask';
        const text = answer.replace(/^\/(act|ask)\s+/, '');
        const next = await attempt(kind === 'act' ? 'Resolving your decision' : 'Investigating', () => engine.turn(ai, model, state, kind, text));
        if (!next) continue;
        state = next;
        currentScreen(ui, state);
      }
      if (abandoned) continue;
      await ui.pause('Press Enter when you have read the result to start reflection.');
      ui.clear();
      ui.say(`\n=== ${state.challenge.title}: Reflection ===`);
      const reflection = await ui.ask('Reflection: What would you revise, and what remains uncertain? (Enter to skip, /back to setup)');
      if (reflection === '/back') continue;
      const review = await attempt('Reviewing your reasoning across five skills', () => engine.review(ai, model, state, reflection));
      if (!review) continue;
      ui.clear();
      ui.say('\n=== REFLECTION & FEEDBACK ===\n' + review.outcome);
      for (const skill of review.skills) ui.say(`\n${skill.skill}\n${skill.feedback}\nTry next: ${skill.nextStep}`);
      ui.say(`\nStrengths:\n${review.strengths.map(x => '- ' + x).join('\n')}\n\nWays to improve:\n${review.improvements.map(x => '- ' + x).join('\n')}\n\nAnother approach: ${review.alternative}\n\nThink about: ${review.reflection}`);
      ui.say('\nSession complete. Choose another challenge or /quit.');
      await ui.pause('Press Enter when you have read the feedback to choose another challenge.');
    }
  } catch (error) {
    if (error.message === 'EXIT' || signal?.aborted) ui.say('\nThanks for playing MindQuest.');
    else { ui.say('MindQuest: ' + error.message); return false; }
  } finally { ui.close(); }
  return true;
}
if (require.main === module) {
  const controller = new AbortController();
  const stop = () => { controller.abort(); process.stdin.destroy(); };
  process.once('SIGINT', stop);
  run({ signal: controller.signal }).then(ok => { process.removeListener('SIGINT', stop); if (ok === false) process.exitCode = 1; });
}
module.exports = { run, clean, terminal };
