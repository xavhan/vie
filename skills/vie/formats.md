# `vie/` file formats

## Rules — `vie/rules.md`

Every rule has an ID cited by goal clauses, and a source. `code`-only rules are to confirm and never ground a verdict.

```markdown
| id   | rule                                                     | source | critical |
|------|----------------------------------------------------------|--------|----------|
| R-01 | An order's amount equals its cart total, taxes included  | user   | yes      |
| R-02 | Only a manager can refund an order                       | doc    | yes      |
| R-03 | A cart expires after 30 minutes                          | code   | to confirm |
```

## Persona — `vie/personas/buyer.md`

```markdown
---
id: buyer
account: BUYER   # account name in config.md
---
Individual ordering furniture. Goal: receive the order at the right price.
Cares about: fair price, delivery tracking.
```

## Step — `vie/steps/S-012-pay.md`

```markdown
---
id: S-012
title: Pay
params: [method]        # optional
retired: false
---
From the cart, pay with {method}.
→ cue: the order moves to status "Paid".
```

## Journey — `vie/journeys/J-007-buyer-order.md`

```markdown
---
id: J-007
title: A buyer orders a chair
kind: nominal           # nominal | negative
domain: Sales           # "by business" grouping on the dashboard
persona: buyer
status: validated       # draft | validated
exclusive: false        # true: changes shared state, runs alone
retired: false
---
**Setup:** [[S-001-log-in]] persona=buyer

**Preconditions:** the catalog contains at least one chair. Creates its own buyer cart, named `vie-J-007-…`.

**Business goal:**
- [R-01] the order is listed in the buyer's history, with an amount equal to the cart total
- [R-04] the order's status is "Paid"

1. [[S-004-search-product]] term="chair"
2. Add the first chair to the cart
   → cue: cart = 1 item
3. [[S-012-pay]] method=card
4. Open order history
```

A negative journey states the expected refusal as its goal:

```markdown
**Business goal:**
- [R-02] the buyer cannot refund their order: the action is absent or rejected, and the order stays "Paid"
```

## Config — `vie/config.md`

```markdown
- Environments:
  - staging (test): https://staging.example.com — reset before a run: `npm run db:seed`
  - prod (production): https://app.example.com — separate session, no reset, data prefixed `vie-`
- Driver: browser (Playwright)
- Parallelism: 4 journeys at once; accounts can be shared across sessions
- Forbidden actions: real card payments, emails to non-`@test.local` addresses
- Stubbed services: Stripe (test mode), email (Mailpit)
- Accounts:
  - BUYER: login `buyer@test.local`, password in `$VIE_BUYER_PWD`
```

## Run — `vie/runs/<timestamp>/`

One writer per file: the orchestrator writes `run.json`, each journey agent writes its own `J-007.json`. Both are rewritten whole on every change. The dashboard merges them: a journey file overrides its entry in `run.json`, and its `observed` findings are added to the run's findings.

`run.json`, written by the orchestrator:

```json
{
  "run": "2026-12-05T14-00",
  "status": "running",
  "journeys": [
    { "id": "J-007", "title": "A buyer orders a chair", "kind": "nominal", "domain": "Sales", "persona": "buyer", "status": "pending" }
  ],
  "findings": []
}
```

`J-007.json`, written by the agent playing J-007:

```json
{
  "id": "J-007",
  "status": "running",
  "verdict": "",
  "clauses": [
    { "rule": "R-01", "met": false, "evidence": "J-007-history.png: $45.60 vs cart $42.00" }
  ],
  "maintenance": "",
  "setup": [
    { "label": "S-001 Log in", "status": "ok", "findings": [] }
  ],
  "steps": [
    { "label": "S-004 Search product", "status": "ok", "findings": [],
      "note": "Searched \"chair\": 12 results, first one in stock", "evidence": "J-007-search.png" },
    { "label": "S-012 Pay", "status": "running", "findings": ["J-007.1"] }
  ],
  "observed": [
    { "id": "J-007.1", "category": "business", "severity": "critical", "state": "open",
      "symptom": "Order amount differs from cart total", "evidence": "J-007.1.png" }
  ]
}
```

At wrap-up the orchestrator assigns `A-` IDs and rewrites provisional IDs in the journey files and in `run.json` `findings`.

- Journey `status`: `pending | running | ok | ok-findings | ko | blocked`.
- Step `status`: `pending | running | ok | ko | blocked`. Optional `note` (one line: what the step did or saw) and `evidence` (file or excerpt) are shown on hover in the dashboard.
- Run `status`: `running | done`.
- Finding `state` in this run: `open | flaky`.
- A step label starting with an `S-` ID is drawn as an interchange on the dashboard when other journeys share it.

## Registry — `vie/findings.md`

One row per finding, across all runs. Rows are never deleted.

```markdown
| id    | category | severity | step  | journeys     | symptom                        | ticket  | state          | runs             |
|-------|----------|----------|-------|--------------|--------------------------------|---------|----------------|------------------|
| A-031 | business | critical | S-012 | J-007, J-012 | Order amount differs from cart | LIN-482 | open           | 2026-12-05T14-00 |
| A-032 | cosmetic | low      | S-004 | J-007        | "Serch" on the button          |         | not-reproduced | 2026-12-04T09-30 |
| A-033 | business | high     | S-012 | J-007        | Pay button inert on first click|         | flaky          | 2026-12-05T14-00 |
```

`state`: `open | flaky | not-reproduced | closed`. Only `open` findings get tickets.

## Report — `vie/runs/<timestamp>/report.md`

```markdown
# Run 2026-12-05T14-00

| journey | kind     | domain | status | clauses              |
|---------|----------|--------|--------|----------------------|
| J-007   | nominal  | Sales  | ko     | R-01 ✘ · R-04 ✔      |
| J-008   | negative | Sales  | ok     | R-02 ✔               |

## Business findings
### A-031 — critical — Order amount differs from cart
Rule R-01. Step S-012, journeys J-007 and J-012. Evidence: `A-031.png`, console: none.
Reproduce: …

## Cosmetic findings
…

## Flaky
A-033 — Pay button inert on first click (not reproduced on replay)

## Blocked journeys
J-011 — step S-020 no longer matches the UI ("Export" moved to a menu). Maintenance: update S-020.

## Coverage
- Untouched screens/actions (map.md): Settings › Invoices, Bulk delete
- Uncited rules (rules.md): R-07
```
