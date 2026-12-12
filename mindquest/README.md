# MindQuest CLI

An Ollama-powered thinking simulation combining decision making, logical deduction, planning and prioritization, critical thinking, and systems thinking. Players investigate evidence, explain decisions, observe consequences, and reflect on alternatives.

## Run

Requires Node.js 22+ and Ollama running locally with an installed chat model. No new npm dependencies are needed.

```powershell
cd C:\xampp\htdocs\cli-games
node mindquest.js
# Or select an installed model directly:
node mindquest.js --model qwen3.5:4b
```

The existing `node index.js` launcher also discovers **mindquest** automatically. The game lists installed local models; it never installs or downloads one. If Ollama is stopped, start it with `ollama serve` (the desktop app may already provide the server).

Choose one of five themes or enter a custom fictional situation, then select easy, medium, or hard. Ollama generates a new challenge incorporating all five thinking skills. Generation and each response may take up to three minutes, depending on hardware and model. Larger instruction-following models may give more consistent results.

## Play

- Type a question, or `/ask QUESTION`, to investigate without spending resources.
- Use `/act ACTION because REASON` to make a decision. Explain your reasoning for useful feedback.
- `/evidence` lists discovered evidence; `/status` shows resources and remaining turns.
- `/brief` repeats the situation; `/help` shows commands.
- `/clear` refreshes the screen with the latest turn and current resources.
- `/finish` moves to reflection early; otherwise reflection starts after three decisions or ten total turns.
- `/back` returns to challenge setup; `/quit`, Ctrl+C, or end of input exits.

Investigations count toward the ten-turn limit. Only actions can consume resources. The terminal displays resource changes and evidence after each turn. Failed requests offer retry or model selection without changing progress. At a failed turn, `/back` cancels that request and returns to the current challenge; at generation or feedback it returns to setup.

Interactive terminals clear the screen between menus, challenge briefings, turn results, reference views, reflection, and feedback. The last result and final feedback stay visible until you press Enter to continue. Clearing keeps terminal scrollback available. Piped input, redirected output, and `TERM=dumb` stay plain text without screen clearing or extra pauses.

The debrief covers each skill, concrete strengths, ways to improve, an alternative with tradeoffs, and a reflection question. It evaluates reasoning using the evidence available at the time. There is no intelligence score or claim of proven cognitive improvement.

## How the LLM runs the game

Ollama generates a structured dossier containing the public briefing, fixed facts, discoverable evidence, constraints, numeric resources, and reasoning criteria. It interprets player input, narrates outcomes, identifies evidence uncovered, proposes resource consumption, and writes the debrief.

The engine preserves the initial dossier, tracks discoveries and the full turn history, validates structured responses, and rejects unknown evidence, duplicate resource changes, negative balances, resource creation, or incomplete skill feedback. Turns are committed only after validation. The feedback prompt includes the information revealed at each turn to discourage hindsight bias.

Narrative relevance, logical consistency, causal consequences, and feedback quality still depend on the model. These semantic properties cannot be guaranteed by JSON validation. This is an LLM simulation rather than a formally verified deduction puzzle engine. Questions do not reveal the dossier directly, but model narration may occasionally disclose too much.

All requests use a loopback HTTP Ollama origin (default `http://127.0.0.1:11434`); redirects and remote/cloud model entries are excluded. Optional environment variables: `OLLAMA_MODEL` and `OLLAMA_BASE_URL` (loopback HTTP origin only). Sessions live in memory and are discarded when leaving a challenge or exiting. No transcript or progress files are written.

## Verify

```powershell
node --test test/mindquest.test.js
```

Tests use mocked Ollama responses for validation, resource accounting, turn limits, model transport, retry, and complete CLI flows. Live play requires your running local Ollama instance.
