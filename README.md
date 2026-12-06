# vie

**Your app, lived in.** An agent skill that tests an application the way people use it: AI agents play your users' business journeys end to end, in parallel, while you watch them on a live metro map.

```
npx skills add xavhan/vie
```

[skills.sh/xavhan/vie](https://skills.sh/xavhan/vie/vie)

![Live run drawn as a metro map: one line per journey, shared steps as interchanges](docs/img/map.png)

## Why

Unit tests check functions. End-to-end scripts check buttons. Neither tells you whether **a buyer can still order a chair at the right price**. vie tests at that level:

- **Journeys, not clicks.** A journey is a business goal ("the order is in the history, at the cart total"), checked against rules you confirmed, not against what the code happens to do.
- **Agents, not scripts.** An agent plays each persona and judges what it sees. Nothing breaks when a button moves; a blocked journey just asks for maintenance.
- **Two buckets.** Every finding is either **business** (wrong result, a goal you can't reach) or **cosmetic** (the goal is reachable but the experience is worse), each with a severity.
- **Stable IDs.** Journeys `J-`, steps `S-`, findings `A-`, rules `R-`. They never change, so tickets match findings run after run. Tickets are suggested, never created without you.

## How it works

The agent walks you through six phases, and you approve each one:

1. **Vocabulary**: agree on the business words (reuses `GLOSSARY.md` or `CONTEXT.md`).
2. **Exploration**: map every screen, action and role.
3. **Business Q&A**: your expectations first, then what the code suggests; setup and safety.
4. **Journeys**: nominal and negative, isolated, built from shared steps.
5. **Validation**: you review the suite.
6. **Run**: journeys play in parallel, test or production (in a separate session), then a report.

Everything lives in a `vie/` folder in your repo, in plain Markdown.

## Watch it live

The dashboard is a zero-dependency Node server. Each journey is a metro line; steps shared by several journeys become interchanges; login and other setup steps sit apart. Hover any station to see what the agent did and saw.

The History view keeps every run so you can see what got fixed and what regressed:

![History view: journeys per run, and each journey's status run after run](docs/img/history.png)

Try it on the demo data (a fictional shop):

```
node skills/vie/scripts/dashboard.mjs docs/demo/runs
```

Then open http://localhost:4747.

The full method is in [`skills/vie/SKILL.md`](skills/vie/SKILL.md).
