# Skate Lab V6 — first increment

Experimental branch; production V5 remains on main. This first increment isolates the retention scheduler and session time allocation in a strict TypeScript domain module. No new database or frontend framework has been wired yet.

- Mastery is historical; review performance is separate.
- Review intervals: 1, 3, 7, 14, 21, 30 days. At least five attempts; >=80% advances, 60–79% shortens, below 60% returns to one day. These are tunable product heuristics, not validated sport-science thresholds.
- One scheduled review per skill per calendar day; skipped skills excluded from automatic reviews.
- Due reviews ordered by due date, then measured consistency; up to three by default.
- Session planner reallocates time to learning or free practice when no review is due.

## Run locally with TypeScript installed

```sh
cd v6
tsc -p tsconfig.json
node dist/domain/retention.test.js
```

Next: integrate React UI, persistence, full catalog and migration, then test iPhone offline. Do not merge or deploy until acceptance tests pass.
