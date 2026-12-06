# vie

A skill for Claude Code and other agents. You describe how your app is used, agents play it like real users, and you follow along on a dashboard.

```
npx skills add xavhan/vie
```

Also on [skills.sh](https://skills.sh/xavhan/vie/vie).

![A run in progress](docs/img/map.png)

## The idea

I wanted tests that check what users actually care about, like "a buyer can order a chair and pays the cart price", instead of individual buttons.

So vie works with journeys. A journey is a business goal played by a persona (buyer, manager, accountant…). An agent plays it in the app and decides if the goal is met. Steps that come back in several journeys, like paying or searching a product, are written once and reused.

When something is wrong, it goes in one of two lists:

- business: the result is wrong, or the user can't get where they wanted;
- cosmetic: it works, but it looks or feels off.

Each journey, step and finding has an ID that never changes (`J-007`, `S-012`, `A-031`). It's how a ticket stays linked to the right problem from one run to the next. The agent suggests tickets at the end, and only creates them if you say yes.

## How it goes

The agent goes through six phases with you, and waits for your OK after each one:

1. Vocabulary: agree on the business words.
2. Exploration: go through the app's screens and roles.
3. Questions: what the app should do, how to log in, what's off limits.
4. Journeys: write them, the normal cases and the ones that should fail.
5. Validation: you go over the list.
6. Run: journeys play in parallel, then you get a report.

Everything is written as Markdown in a `vie/` folder in your repo.

## The dashboard

Each journey is a line on a metro map. When two journeys share a step, they meet at the same station. Hover a station to see what the agent did there.

The History tab shows past runs side by side, so you can see what got fixed and what broke again.

![History of three runs](docs/img/history.png)

To try it with the example data (a made-up furniture shop):

```
node skills/vie/scripts/dashboard.mjs docs/demo/runs
```

and open http://localhost:4747.

The full method is in [`skills/vie/SKILL.md`](skills/vie/SKILL.md).
