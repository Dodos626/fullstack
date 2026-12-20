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

The service worker (`apps/scoreboard/src/sw.js`, built by vite-plugin-pwa) gets a precache
list with content hashes from every build, so phones pick up the new app without a manual
version bump.

Account → Versions lists every version and its changes.

## Scoreboard tutorials

For every new feature or changed user flow, review the tutorials as part of the release:

1. Update affected guides in `apps/scoreboard/src/tour/steps.js`, or create a guide when
   the feature needs a new explanation. Bump an existing guide's `version` when its flow changes.
2. Add or update tutorial text in English and Greek in `src/i18n/messages.js`.
3. Keep `data-tour` targets accurate, including empty states and mobile layouts. Never
   start a contextual guide on a page where its required target is missing.
4. Make guides replayable from Account → Guides. Link relevant What's new items to
   guides with working destinations; player-specific destinations must resolve for the viewer.
5. Verify the announcement, guide launch/replay, and dismissal. Explain the new feature
   in the release notes even when a separate tutorial is unnecessary.
