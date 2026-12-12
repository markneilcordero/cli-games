const text = { type: 'string', minLength: 1, maxLength: 1800 };
const number = (min, max) => ({ type: 'integer', minimum: min, maximum: max });
const array = (items, min = 1, max = 8) => ({ type: 'array', items, minItems: min, maxItems: max });
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const skills = ['Decision making', 'Logical deduction', 'Planning and prioritization', 'Critical thinking', 'Systems thinking'];
const challengeSchema = object({
  title: text, briefing: text, goal: text,
  constraints: array(text),
  resources: array(object({ name: text, unit: text, amount: number(1, 100000) }), 1, 4),
  facts: array(text, 3, 10),
  evidence: array(object({ id: text, topic: text, finding: text }), 4, 8),
  criteria: array(text, 5, 8)
});
const turnSchema = object({
  narrative: text,
  evidenceIds: array(text, 0, 8),
  changes: array(object({ resource: number(0, 3), delta: number(-100000, 0), reason: text }), 0, 4)
});
const reviewSchema = object({
  outcome: text,
  skills: array(object({ skill: { type: 'string', enum: skills }, feedback: text, nextStep: text }), 5, 5),
  strengths: array(text, 1, 3), improvements: array(text, 1, 3),
  alternative: text, reflection: text
});

function validate(value, schema, path = 'response') {
  const fail = () => { throw new Error(`Invalid model response at ${path}. Retry or choose another model.`); };
  if (schema.type === 'string') {
    if (typeof value !== 'string' || value.trim().length < (schema.minLength || 0) || value.length > (schema.maxLength || 1800) || (schema.enum && !schema.enum.includes(value))) fail();
  } else if (schema.type === 'integer') {
    if (!Number.isInteger(value) || value < schema.minimum || value > schema.maximum) fail();
  } else if (schema.type === 'array') {
    if (!Array.isArray(value) || value.length < schema.minItems || value.length > schema.maxItems) fail();
    value.forEach((v, i) => validate(v, schema.items, `${path}[${i}]`));
  } else {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !Object.hasOwn(schema.properties, k))) fail();
    for (const key of schema.required) validate(value[key], schema.properties[key], `${path}.${key}`);
  }
  return value;
}
function validateChallenge(value) {
  validate(value, challengeSchema);
  if (new Set(value.evidence.map(e => e.id)).size !== value.evidence.length || new Set(value.resources.map(r => r.name)).size !== value.resources.length) throw new Error('Model repeated evidence IDs or resource names. Retry.');
  return value;
}
module.exports = { skills, challengeSchema, turnSchema, reviewSchema, validate, validateChallenge };
