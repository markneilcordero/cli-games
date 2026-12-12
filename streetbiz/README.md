# StreetBiz CLI

Choose from 14 preset small businesses or create your own with option 15, then run one for five trading days. A local Ollama model creates daily events, interprets your written plans, answers business questions, and reviews your decisions. The game calculates the accounts and inventory.

Each business has its own products, starting cash, overhead, storage capacity, demand and shelf lives:

1. Lemonade stand
2. Neighborhood grocery
3. Fruit stall
4. Street snack cart
5. Flower stand
6. Coffee cart
7. Bakery stall
8. Vegetable stall
9. Barbecue stand
10. Ice cream cart
11. Bottled drinks kiosk
12. Egg and dairy stall
13. Fresh fish stall
14. Oil-based perfume shop
15. Create your own business

Option 14 sells oil-based, alcohol-free fragrances: fresh floral and warm amber 10 ml roll-ons, 30 ml perfume oil bottles, and discovery gift sets. Starting cash is 350 credits, daily overhead is 12 credits, and storage holds 80 sale units. Purchase costs include oil, bottles, labels and packaging. Each item is a finished retail unit; the game focuses on pricing, inventory, customer preferences and marketing. Its 30-day stock window is a simplified game setting rather than a real perfume expiry estimate.

## Run

Requires Node.js 22+ and Ollama running locally with an installed chat model. No new dependencies.

```powershell
cd C:\xampp\htdocs\cli-games
node streetbiz.js
# Or pick an installed model directly:
node streetbiz.js --model qwen3.5:4b
```

Also available as **streetbiz** in `node index.js`, or through `npm run streetbiz`. Uses MindQuest's loopback-only Ollama connection and terminal display. `OLLAMA_MODEL` and `OLLAMA_BASE_URL` work the same way. No models are downloaded automatically. Responses can take up to three minutes on CPU.

## Play

Select **15. Create your own business** to describe a shop or stall, its location and products. At the separate budget prompt, enter an exact amount from 10 to 10000 credits (up to two decimal places), or press Enter to let Ollama propose one. An explicit budget overrides any budget mentioned in the description and is enforced by the game. Ollama proposes 1-4 products, costs, reference prices, demand, shelf lives, storage capacity and daily overhead. The setup is validated for unique products, positive margins, storage for a starter stock of 10 units per product, and enough cash for that stock plus five days of overhead. These checks do not guarantee profit; an unaffordable generated setup must be regenerated or revised.

Review the generated setup before choosing **play**, **edit description**, **regenerate**, or `/back`. Money amounts in the preview are displayed in credits. Custom businesses start with empty stock and use the same trading rules as presets. Setups remain in memory for the current run; they are not saved. Generation errors offer retry, model selection, or cancellation back to the menu.

The game balances generated reference prices to leave a margin for overhead and ensures storage for starter stock. With an explicit budget, generation limits costs to fit it; with an automatic budget, the game raises the proposed cash if needed to fund starter stock and five days of overhead. The preview shows the final balanced setup. Actual profit still depends on your decisions and daily events.

Choose a business. Each morning, read the local event, customer comment, and demand conditions, then write a plan:

```text
Buy 40 lemonade cups and 20 iced tea cups.
```

Enter the whole plan on **one line**, for example:

```text
Buy 40 lemonade cups at a selling price of 1.50 credits and 20 iced tea cups at 1.20. Spend 2 credits on marketing because the park is busy today.
```

The model turns it into proposed quantities, prices, and marketing. Review every amount, then choose **open** or **edit**. Purchases mean additional units, not target stock levels. Unspecified details are proposals; the confirmation screen is authoritative. Plan costs and daily receipts are calculated by the game rather than written by the model. No cash is spent before you open.

- `/ask QUESTION`: ask your business mentor; does not advance the day or spend money.
- `/stock`: inspect quantities, purchase costs, reference prices and expiry dates.
- `/status`: review cash, inventory value, profit and overhead.
- `/ledger`: review completed days.
- `/clear`: redraw today's dashboard; `/help`: show instructions.
- `/finish`: end early and get feedback; `/back`: discard this business and select another.
- `/quit`, Ctrl+C or end of input: exit.

Interactive screens clear between stages. Day results and the final debrief wait for Enter before continuing. Terminal scrollback remains available. Piped input and redirected output have no clearing or reading pauses.

After five days, or when cash cannot cover daily overhead, review pricing and margins, stock and spoilage, cash flow, customer needs, and planning. Sessions are held in memory; exiting or choosing another business discards progress.

## Simulation rules

All displayed money is fictional **credits**, with integer cents used internally. Product costs and daily overhead are fixed by the selected or confirmed business setup. Loans, staff, new products, supplier negotiation and upgrades are not implemented during trading; asking the model for these does not add them to the game.

Daily event demand ranges from 50% to 150% for each product. Potential demand is:

```text
floor(base demand * event percentage / 100
      * max(0, 2 - selling price / reference price)
      * (1 + marketing boost / 100))
```

Demand is capped at 200 per product; marketing adds one percentage point per whole credit, capped at 50. At the reference price the price multiplier is 1; at twice the reference price demand is zero. Sales are limited by available stock. These transparent, simplified rules are game mechanics, not market predictions.

Purchases, marketing and overhead must be affordable **before sales**. Storage limits apply before opening. Oldest stock sells first. A shelf life of one day means unsold units spoil that evening; other stock carries over until its expiry day.

Daily profit = revenue - cost of units sold - spoiled stock at cost - marketing - overhead. Purchases reduce cash immediately; unsold, unexpired inventory remains an asset valued at purchase cost. Total profit is closing cash plus inventory value minus starting cash. Inventory value does not guarantee future resale proceeds.

Ollama cannot directly change cash, invent stock, or override these accounting rules. Model output is validated and failed requests can be retried or cancelled without committing a trading day. Narrative quality, plan interpretation, and feedback still depend on the chosen model.

## Verify

```powershell
node --test test/streetbiz.test.js test/mindquest.test.js
```

Tests cover all 14 presets and custom businesses through five-day engine and CLI runs, custom setup validation, preview/edit/regenerate/cancel flows, menu range errors, exact accounts, stock carryover, expiry, oldest-first sales, price effects, marketing limits, rejected plans, retries, editing, and interactive screen transitions. Automated tests use mocked models; live model quality depends on Ollama and hardware.
