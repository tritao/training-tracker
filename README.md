# Training Tracker

A local-first workout tracker for a beginner full-body A/B training plan.

## Features

- Log workout sets, warm-up completion, notes, and session history.
- Run a rest timer between sets.
- Track bodyweight and measurements over time.
- Export and import browser data as JSON.
- Keep the public workout plan and equipment notes in readable JSON and Markdown files.

## Run locally

The app loads `PLAN.json` with `fetch`, so open it through a local HTTP server rather than directly from `file://`:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

There is no build step or dependency installation required.

## Project files

- `index.html`, `styles.css`, `app.js` — the browser app.
- `PLAN.json` — the public, anonymized workout plan.
- `GYM-EQUIPMENT.md` — available equipment and gym notes.
- `PROFILES.json` and `MEAL-LOG.json` — local-only personal data files; they are intentionally ignored by Git.

## Data and privacy

Workout history, notes, and body measurements are stored in the browser's local storage. Use Export regularly if the data matters.

Personal profile and meal files are excluded from the repository. Keep any local copies private, and do not force-add them to a public repository.
