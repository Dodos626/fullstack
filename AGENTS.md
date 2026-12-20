# Notes for coding agents

## Scoreboard versions (`apps/scoreboard`)

The scoreboard app is versioned, and every update shows users a "What's new" for its version.
Version 0.0.1 is the first one (2026-12-17).

**Before finishing any scoreboard update, ask the user which version it is.** Don't pick the
number yourself. Then:

1. Add an entry at the end of `RELEASES` in `apps/scoreboard/src/tour/releases.js` with the
   version, the date and one item per user-visible change.
2. Add each item's `title` and `body` under `whatsNew.items` in
   `apps/scoreboard/src/i18n/messages.js`, in English and Greek.
3. Set `"version"` in `apps/scoreboard/package.json` and `package-lock.json` to the same
   number.
4. Set `VERSION` in `apps/scoreboard/public/sw.js` to the same number, so phones drop the old
   cached app.

Account → Versions lists every version and its changes.
