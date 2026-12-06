---
name: vie
description: Simulate business life on an application — an agent plays macro user journeys, one per business role, monitored on a real-time dashboard. Use when designing, writing or running business-journey tests, or when the repo has a `vie/` folder.
---

# vie

You simulate the **life** of an application: real personas reach their business goals end to end while you observe. Tests are **macro**: a **journey** is a business goal, not a button. **Steps** are shared across journeys.

The method is technology-agnostic. Drive the app with whatever fits the repo: a browser (Playwright, Chrome, Orca) for a web UI, `curl` for an API, a simulator for mobile.

Write every file in the user's language. File formats: [formats.md](formats.md).

## Layout in the tested repo

```
<repo>/
  GLOSSARY.md            ← vocabulary (or CONTEXT.md if it already exists)
  vie/
    map.md               ← what exploration found
    rules.md             ← business rules, each with its source
    config.md            ← environment, safety, accounts, data reset
    personas/
    steps/S-012-pay.md
    journeys/J-007-buyer-order.md
    findings.md          ← registry of findings across all runs
    runs/<timestamp>/run.json + report.md + evidence
```

## On start

1. Look at what exists in `vie/` and the glossary, and check each phase's completion criterion.
2. **Announce the six phases to the user before doing anything else**: one line per phase saying what it does, marked ✔ done or ○ to do, and name the phase you start with.
3. Start at the first phase whose completion criterion is not met. If everything is ready and the user wants a run, go straight to phase 6.

## Phases

Each phase ends with the **user's explicit approval** before the next one starts.

### 1. Vocabulary

Start from `GLOSSARY.md` or `CONTEXT.md` if present; otherwise create `GLOSSARY.md`. If the `domain-modeling` skill is available, use it.

Read the code and the UI to collect business terms. For every fuzzy, overloaded or conflicting term, propose a canonical term and let the user decide, **one question at a time**.

**Done when:** every concept the journeys will touch (roles, objects, statuses, actions) has a definition in the glossary.

### 2. Exploration

Use the app for real and read the code of its routes and screens. Record screens, possible actions, roles and status transitions in `vie/map.md`, using glossary terms.

**Done when:** every route or screen in the code appears in the map, or is explicitly marked out of scope.

### 3. Business Q&A

The code shows what the app *does*; the business truth is what it *should* do. Collect the truth first, from sources independent of the code.

1. **Expectations first.** Before showing anything you inferred, ask the user, **one question at a time**: who uses the app, for which goals, which rules are critical, what would be costly if it broke. Read any docs, specs or tickets they point you to.
2. **Then your inferences.** Present what you inferred from the code that the user did not state, and ask about each item.
3. Write `vie/rules.md`. Every rule carries its **source**: `user`, `doc` or `code`. A `code`-only rule is *to confirm*: it describes the implementation, so it can never ground a verdict.
4. **Setup**, in `vie/config.md`:
   - each environment: its URL and its kind, `test` or `production`;
   - **forbidden actions** (real payments, emails to real people…) and which external services are stubbed;
   - one account per persona; for secrets, the name of the environment variable, never the value;
   - for a `test` environment, the command that resets data before a run. A `production` environment has no reset;
   - **parallelism**: how many journeys the environment tolerates at once, and whether one account can be logged in from several sessions at the same time. If it cannot, ask for one account per parallel slot. Aim for the highest parallelism the environment allows.

**Done when:** every rule in `rules.md` has a source, one file per persona exists in `vie/personas/`, and `config.md` covers environments, forbidden actions, accounts, parallelism and, for `test` environments, the reset.

### 4. Journeys

Write journeys in `vie/journeys/` and reusable steps in `vie/steps/`.

- Every journey opens with a **business goal** written as an **observable end state**, split into clauses you can check one by one ("the order is in the history" AND "its amount equals the cart total"). Each clause cites the rule it checks from `rules.md`.
- Every journey is **isolated**, so journeys can run in parallel. It declares its **preconditions** and creates the data it needs in its first steps, named `vie-<J-id>-…` so it is recognizable and never collides with another journey's data. It never relies on another journey.
- A journey that changes **shared state** (a global setting, data other journeys read) is marked `exclusive: true`: it runs alone.
- Every critical goal gets a **nominal** journey and at least one **negative** journey: a forbidden role, an invalid input, a cancellation, an empty state. A negative journey succeeds when the app refuses correctly.
- **Setup is not a journey step.** A step that only brings the persona to the starting point (log in, pick the workspace) and that most journeys need goes in the journey's `Setup:` line, not in its numbered steps. It is played before the steps, but it is not part of the journey: give it its own nominal and negative journeys instead (a valid login, a wrong password).
- An action that appears in two journeys becomes a step. Steps take parameters: `[[S-012-pay]] method=card`.
- `→ cue:` lines express intent. They are cues, not assertions.
- Assign IDs per the Identifiers section. New journeys are `draft`.

**Done when:** every business goal in `rules.md` is covered by a nominal journey, and every critical one also by a negative journey.

### 5. Validation

Present the suite as a table: ID, title, kind (nominal / negative), domain, persona, goal clauses. The user amends, retires or adds journeys; the ones they accept become `validated`.

**Done when:** every journey is `validated` or `retired`.

### 6. Run

1. **Environment check.** Find the target URL in `config.md`; if it is missing, stop and ask the user. In `production`:
   - play in a **separate session**: a fresh browser context or profile, logged in only with the dedicated accounts of `config.md`, never the user's own session;
   - never run a reset; data created by journeys carries the `vie-` prefix;
   - forbidden actions apply as everywhere.
2. Create `vie/runs/<timestamp>/run.json` with every validated journey `pending`.
3. Give the user the dashboard URL (`http://localhost:4747`). If nothing listens on port 4747 yet, start it in the background on the runs folder: `node <skill-dir>/scripts/dashboard.mjs vie/runs`. A dashboard already running is reused, never restarted: it picks up the new run by itself and keeps earlier runs browsable (run strip, History view).
4. In a `test` environment, reset data once.
5. Play the journeys **in parallel**, as many at once as `config.md` allows.
   - Each journey gets a fresh subagent and its own browser session. Give it the journey, its steps, the persona, `config.md`, the rules the goal cites, the glossary and the Observation section below — and no source code: it plays a user.
   - `exclusive` journeys run afterwards, alone, one after another; in a `test` environment, reset data before each one.
   - If you cannot spawn subagents, play the journeys one after another.
   - **One writer per file.** A journey agent writes only `runs/<timestamp>/J-007.json`, rewritten whole at every step, with a one-line `note` of what each step did or saw and its `evidence`. The orchestrator writes only `run.json`. The dashboard merges them.
   - A journey agent gives each finding a provisional ID (`J-007.1`, `J-007.2`…). Only the orchestrator assigns `A-` IDs, at wrap-up.
6. Once every journey has a final status, do the Wrap-up, then set `run.json` to `done`.

**Done when:** every journey has a final status, and every finding has an `A-` ID in `findings.md`.

## Observation

The agent playing a journey acts as the persona with a tester's eye: it records **everything** abnormal, including what lies outside the journey's goal. It never takes a forbidden action from `config.md`.

From the first navigation, it captures **console errors** and **failed requests** (4xx/5xx). They are evidence, classified by their consequence like any other observation.

### Journey status

- `ok`: every goal clause is met, no finding.
- `ok-findings`: every goal clause is met, at least one finding.
- `ko`: at least one goal clause is not met, because of the app. This includes a setup step that fails because of the app: record the finding on the setup step, once, and the journeys that depend on it are `ko`.
- `blocked`: the journey could not be played to the end because of the **test or its environment**: environment down, wrong credentials, a forbidden action required, a step that no longer matches the UI. A blocked journey produces no finding and no ticket: it produces a **maintenance** note (what to fix in the journey, the config or the environment).

The verdict lists every goal clause, met or not, each with its **evidence**: screenshot, response excerpt or value read. A clause without evidence is not met.

### Recording a finding

1. **Reproduce first.** Replay the action once. Reproduced → a finding. Not reproduced → a `flaky` finding: logged, never ticketed.
2. **Category.** Ask one question: *does a user following this journey end up blocked, or with a wrong business result?*
   - **Yes → `business`.** A rule is violated, an action is impossible, data is wrong, a status is inconsistent, a role sees or does what it should not.
   - **No → `cosmetic`.** The goal stays reachable but the experience is degraded: typo, misalignment, unclear label, broken image, annoying slowness.

   Judge the consequence, not the appearance: a misleading label that leads to a business error is `business`. A cosmetic finding never makes a journey `ko`. Both categories matter equally; they go into two separate sections.
3. **Severity**, within the category:
   - `critical`: data loss or corruption, money, security, or a core goal impossible.
   - `high`: a goal fails, or needs a workaround a user would not find.
   - `medium`: a goal is reachable but wrong in a visible secondary way.
   - `low`: minor, rare or barely noticeable.
4. **Evidence:** a screenshot, the reproduction steps, and any console errors or failed requests.

## Identifiers

Three prefixes, each with its own sequence: `J-` journeys, `S-` steps, `A-` findings (anomalies).

- Next ID = highest existing ID + 1, retired ones included.
- IDs are **immutable**: a rename changes only the readable part of the filename, never `J-007`.
- IDs are **never reused**. A deleted item stays in the repo with `retired: true`.
- If a journey's meaning truly changes, retire it and create a new one.

**Matching findings.** At wrap-up, the orchestrator first merges the provisional findings of the run that describe the same defect. Then, before assigning a new `A-`, list every finding in `findings.md` on the same step, whatever its state, and decide explicitly for each: same defect or not. Same defect → keep its ID and add the run and the affected journeys; a `flaky` or `not-reproduced` finding seen again and reproduced becomes `open`. Only a defect matching none of them gets a new ID.

## Wrap-up

1. Assign `A-` IDs (see Matching findings), update `vie/findings.md`, and replace provisional IDs with `A-` IDs in the journey files.
2. Write `report.md`:
   - the verdict table, one row per journey;
   - business findings, then cosmetic findings, each sorted by severity;
   - flaky findings;
   - blocked journeys with their maintenance notes;
   - **coverage**: the screens and actions of `map.md` no journey touches, and the rules of `rules.md` no goal clause cites.
3. List `open` findings without a ticket and offer to create one per finding in the repo's tracker (Linear, GitHub…). **Create nothing without the user's approval.**
   - Title: `[vie A-031] <symptom>`.
   - Labels: the category and the severity.
   - Body: the related `J-` and `S-` IDs, the rule violated, the evidence and reproduction steps.
   - Once a ticket exists, record its reference in `findings.md`.
4. Report findings that have a ticket but were not observed in this run: set them to `not-reproduced` and let the user decide whether to close the ticket.
