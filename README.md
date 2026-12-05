# vie

[skills.sh](https://skills.sh/xavhan/vie/vie)

An agent skill that simulates business life on an application: an agent plays macro user journeys, one per business role, and you follow them on a real-time dashboard.

```
npx skills add xavhan/vie
```

The method runs in six phases: vocabulary, exploration, business Q&A, journeys, validation, run. Findings are split into **business** and **cosmetic**, each with a severity, and carry stable IDs (`J-`, `S-`, `A-`) so tickets can be matched across runs.

See [`skills/vie/SKILL.md`](skills/vie/SKILL.md).
