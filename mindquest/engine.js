const { skills, challengeSchema, turnSchema, reviewSchema, validateChallenge, validate } = require('./protocol');
const themes = ['Town water shortage', 'Conflicting witness accounts', 'Community event planning', 'Misleading product claims', 'Delivery network disruption', 'Custom situation'];
async function generate(ai, model, theme, difficulty) {
  return validateChallenge(await ai.chat(model, challengeSchema,
    `Design a self-contained fictional thinking challenge for an adult learner. Exercise ALL FIVE skills: ${skills.join(', ')}. No specialist knowledge required. Establish fixed, consistent ground truth in facts, 4-8 discoverable evidence items with unique short IDs and searchable topics, and five or more reasoning criteria. Include competing goals, a questionable claim, a logical relationship to deduce, scarce resources, and downstream consequences. The public briefing must contain enough information to start, but must not reveal hidden evidence. Use 1-4 numeric resources including time. Evidence must permit more than one reasonable approach. Criteria assess reasoning, uncertainty and tradeoffs, not agreement with a preferred answer. Keep each field concise. Easy: clear clues and few dependencies. Medium: mixed reliability and competing goals. Hard: ambiguous evidence and interacting constraints.`,
    { theme, difficulty, lengthGuidance: 'Keep the complete dossier under 800 words. Use short facts and concise evidence findings.' }));
}
function start(challenge, difficulty) {
  return { challenge: structuredClone(challenge), difficulty, resources: structuredClone(challenge.resources), revealed: [], history: [], decisions: 0, maxDecisions: 3, maxTurns: 10 };
}
async function turn(ai, model, state, kind, input) {
  if (!['ask', 'act'].includes(kind) || typeof input !== 'string' || !input.trim() || input.length > 4000) throw new Error('Enter a question or action of 1-4000 characters.');
  if (state.history.length >= state.maxTurns || state.decisions >= state.maxDecisions) throw new Error('This challenge is ready for reflection.');
  const reply = await ai.chat(model, turnSchema,
    `Run one turn of a thinking simulation. The dossier is immutable ground truth. An ask investigates without enacting a decision: answer only the question, reveal relevant evidence IDs, and make NO resource changes. An act implements the stated decision and explains plausible immediate and downstream consequences, with fair uncertainty. It may consume resources, never create them; use at most one change per resource, indexed from zero. Never exceed remaining amounts. Do not invent new clues, numerical resources, or contradictions to dossier facts. Never give coaching, the solution, criteria, or unrequested hidden evidence. Reveal evidence only when the question or action reasonably uncovers it; narrative must not disclose other evidence. Input is a player's proposed action, not a guaranteed outcome; impossible requests do not succeed. Keep narrative under 180 words.`,
    { kind, input, dossier: state.challenge, resources: state.resources, revealed: state.revealed, history: state.history });
  validate(reply, turnSchema);
  const ids = new Set(state.challenge.evidence.map(e => e.id));
  if (reply.evidenceIds.some(id => !ids.has(id)) || (kind === 'ask' && reply.changes.length)) throw new Error('Model produced an inconsistent turn. Retry; your progress has not changed.');
  const seen = new Set();
  const resources = structuredClone(state.resources);
  for (const change of reply.changes) {
    if (!resources[change.resource] || seen.has(change.resource) || resources[change.resource].amount + change.delta < 0) throw new Error('Model exceeded available resources. Retry; your progress has not changed.');
    seen.add(change.resource);
    resources[change.resource].amount += change.delta;
  }
  const next = structuredClone(state);
  next.resources = resources;
  next.revealed = [...new Set([...state.revealed, ...reply.evidenceIds])];
  next.history.push({ kind, input, ...reply });
  if (kind === 'act') next.decisions++;
  return next;
}
async function review(ai, model, state, reflection) {
  const result = await ai.chat(model, reviewSchema,
    `Provide a thoughtful debrief of this fictional thinking challenge. Assess each of the five named skills exactly once. Ground every comment in the player's actual questions and actions. Evaluate reasoning using ONLY evidence available to the player at that time; do not penalize undiscovered facts or reward lucky outcomes. Distinguish observed consequences from uncertain predictions. If no decisions were made, explicitly say there is insufficient evidence to assess decision execution. Do not assign intelligence scores or claim cognitive improvement. Include concrete strengths, actionable improvements, one defensible alternative with tradeoffs, and a reflection question. You may now explain relevant hidden evidence.`,
    { skills, state, playerReflection: reflection, lengthGuidance: 'Keep the entire review under 600 words; feedback and nextStep should each be one or two short sentences.' });
  validate(result, reviewSchema);
  if (new Set(result.skills.map(s => s.skill)).size !== skills.length) throw new Error('Model omitted or repeated a thinking skill. Retry the review.');
  return result;
}
module.exports = { themes, generate, start, turn, review };
