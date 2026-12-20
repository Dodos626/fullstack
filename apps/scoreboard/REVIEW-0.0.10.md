# Scoreboard review (after 0.0.10)

**Status:** fixed in 0.0.11, except the items listed under "Still open" at the end.

Four read-only reviews of the 0.0.9 snapshot (backend tournaments, backend stats/players, app,
i18n/tour/PWA/deploy), checked against the code. Size: backend ~12.4k lines, app ~28.8k
(including 3.2k of translations and ~6.7k of CSS), tests ~3.2k.

## 1. Bugs

### High: fix before or with 0.1.0

| #   | Where                                                             | Problem                                                                                                                                                                                                      | Fix                                                                                                                               |
| --- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| B1  | `tournaments.service.js` `perRound`                               | Commander top-cut waiting seeds are stored as `byes`, so seeds 1–2 get a free win (+5 pts, a W in their form) once the cut starts. This skews final standings and prizes.                                    | Only count byes and losses from rounds whose phase isn't `cut`                                                                    |
| B2  | `tournaments.service.js` `updateEntries`, `deleteTournament`      | No row lock while rewriting `meta.pairings`. Pairing a round while adding a late player can erase the new round's pairing.                                                                                   | Lock like `loadForPairing`; one `loadManaged(req, id, tx)` helper                                                                 |
| B3  | `hooks/useApi.js` + `Loadable`                                    | Moving between two tournaments or players (same route, new id) shows the **previous** one until the fetch returns                                                                                            | Store which URL the data belongs to; show nothing stale                                                                           |
| B4  | `public/sw.js` install                                            | Only `/` and the icons are cached at install, so the first offline open can be a blank page. Old tabs break after a release (old asset cache deleted, no reload on chunk error).                             | `vite-plugin-pwa` (injectManifest, keep the push handlers) + reload on `vite:preloadError`                                        |
| B5  | `players.service.js`, `badges.service.js`, `shared.loadStatGames` | A profile loads every club game about 4 times plus `getTournament` for **every** finished tournament. Every saved result recomputes badges over all games twice per player. Fine now, slow as history grows. | Load club games once per request (cache keyed by a "games changed" counter); store tournament outcomes when a tournament finishes |

### Medium

- **Deleting or moving a paired table** (`games.service.js` delete/update) silently drops a
  match; pairing the next round still succeeds. Refuse it unless the round is unpaired first.
- **Smaller cut after drops** (`pairNextRound`): a cut of 3/5/9 gives a 400 error. Pick the
  largest allowed cut size that fits.
- **VP pod swap band** uses `SCORING.vp.win` (3) instead of the game's win points (Catan 1,
  TI4 5).
- **PATCH `currentRound` / `scoring`** is allowed after pairing and can corrupt the event. Block
  both once rounds are paired (non-manual).
- **Time zones:** stats, summary, challenges and the year review use UTC days, months and years.
  0.0.10 added `scoreboard.time.js` (Athens time; a night past midnight counts once) and uses it
  for badges and Player of the month. Move `stats.js`, `scoreboard.summary.js`,
  `scoreboard.challenges.js` and `Summary.jsx` to it too.
- **Badges depend on the viewer:** giant slayer and high score use the club context of the games
  the _viewer_ can see. Compute from all games, then hide hidden leaderboards.
- **Unbeaten Swiss** goes to players who dropped after round 2; **two players tied for first**
  give a random champion in the badge.
- **`GET /games/:id`** has no visibility check (hidden leaderboards, private drafts).
- **Notifications in more than one backend process** (clock and reminder state is in memory)
  would be duplicated, and a restart inside the window re-sends. Fine with today's single
  container; store "sent" in the database before scaling.
- **Offline outbox replays aren't idempotent** (lost response → saved twice; two tabs flush the
  same queue; items survive a log-out). Send the outbox id as an idempotency key; lock with
  `navigator.locks`.
- **Push:** the permission prompt runs after an API await (iOS can drop the tap); `syncPushLanguage`
  triggers a reload of every screen; there's no `pushsubscriptionchange` handler; the
  notification-click URL isn't limited to the site.
- **Sheets carry over between ids** (edit sheet open → tap a notification → it edits another
  tournament). Key pages by their id param.
- **Security headers:** the scoreboard site (Caddy) sends no CSP/HSTS/nosniff/referrer policy.
- **Deploy:** `render-env.py` breaks on secrets ending in `\`; migrations run while the old
  backend is live (must stay backward-compatible) with no backup first; `caddy validate` runs
  after the new container is already up.

### Low

- Late players: the current round gets the missed-round result even while it's still being
  played; `late.from` goes stale after an unpair; late byes block real byes.
- Confirming a report doesn't lock the game, so two confirms at once double-write.
- Hard-coded English: "vs ", "T{team}", push error messages, a chart label.
- A stale `?tab=` shows an empty tournament page.
- Dialogs: no focus trap; tabs and menu lack keyboard and ARIA support.
- Greek: "Leaderboard" is both "Βαθμολογία" (54) and "Κατάταξη" (22); "playoff"/"Πλέι-οφ";
  "Ο/Η {name}" slashes; untranslated bye/pods/badges (often fine for players, but should be
  chosen deliberately).
- Google Fonts: not cached offline, a GDPR concern, missing in offline share images.

## 2. Improvements

- Lazy-load Tournament, PlayerProfile, Rivalry, Account, Manage and the four big forms in
  `ActionsContext` (only Live, Summary and now DeckPage are lazy).
- Memoize `useApi`'s return value; refetch when the tab becomes visible; drop the duplicate GET
  in `advance`.
- `getTournament` converts games three times and computes the plan twice; `createTables` runs
  2 queries per table inside the lock (use one bulk insert).
- `getLeaderboard` returns both `stats` and `breakdowns.fields` (same data).
- Indexes: 0.0.10 added `savedDeckId`, `TournamentPlayers(playerId)` and `Games(status,
playedAt)`. Still missing: `Tournaments(leaderboardId)` and `AuditLogs(createdAt)`.
- CI: run the translation and guide-target checks (the scripts used during these releases).
- Self-host fonts (`@fontsource`).

## 3. Reducing code (≈ 1,300–1,500 lines)

| Area                                                                             | How                                                                                                                                                                  | Lines saved |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| Unused translations                                                              | 31 keys × 2 languages (`home.tonight`, `report.count*`, `summary.gamesLine`, …)                                                                                      | ~140        |
| Unused CSS                                                                       | `.tonight*`, `.lb{Icon,Logo,Count}`, `.openSummary*`, `.scoreOptionActive`, …                                                                                        | ~150        |
| Duplicated CSS                                                                   | ellipsis, focus ring, plain list, auto-fit grid repeated in 25 places → shared classes                                                                               | ~100        |
| `share/images.js`                                                                | named text styles + one `drawHeader` for the 3 images                                                                                                                | ~90         |
| Stats helpers                                                                    | `rate`, `byPlayedAt`, `key`, `opponentsOf`, W/D/L tallies and streaks repeated across stats/badges/summary/challenges → `scoreboard.util.js`                         | ~200        |
| Field stats                                                                      | `computeFieldStats` overlaps `computeBreakdowns`                                                                                                                     | ~45         |
| Visible-leaderboard filter                                                       | repeated 4× → `visibleLeaderboardIds(viewer)`                                                                                                                        | ~35         |
| Tournament outcome                                                               | `tournamentFinish` (summary) and `tournamentResult` (badges) read the bracket twice                                                                                  | ~40         |
| `pairNextRound` (270 lines)                                                      | one strategy per structure returning `{tables, byes, pairing, phase}`; lookup tables instead of nested ternaries                                                     | ~60         |
| `getTournament` (200 lines), `loadManaged`, `assertVisible`, schema `.partial()` |                                                                                                                                                                      | ~130        |
| Dead code                                                                        | `STRUCTURES`, `TIEBREAK_FOR`, `BADGE_DEFINITIONS`, `SHAPE_LIMITS`, `findLeaderboard`, `CLUB`, `meta.phase` (derivable)                                               | ~50         |
| `Tournament.jsx`                                                                 | `Controls` button map, one result sheet for both shapes, bye/loss/rest name lists, `confirmThen`, `useSubmit` instead of 9 busy states, shared `DraftPods` with Live | ~230        |
| Leaderboard search params, Live helpers                                          | `useSearchParamsPatch`, loops                                                                                                                                        | ~35         |
| Service worker                                                                   | `vite-plugin-pwa` replaces most of `sw.js` and the manual VERSION step                                                                                               | ~60         |

## 4. Rewrites (cost / benefit / verdict)

| Candidate                                                                                                                        | Cost                        | Benefit                                               | Verdict                                        |
| -------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------- | ---------------------------------------------- |
| Split `Tournament.jsx` (1,222 lines) into `pages/tournament/*` (page, actions hook, menu, hero, controls, rounds, cards, sheets) | ~1 day, low risk            | Reviewable diffs, lazy-loadable, memoizable rows      | **Do in 0.1.0**                                |
| `useApi` rewrite (or TanStack Query)                                                                                             | a few hours                 | Fixes B3, stale data, refetch on focus, dedupe        | **Do**                                         |
| `vite-plugin-pwa` (injectManifest) + self-hosted fonts                                                                           | ~0.5 day                    | Fixes B4, cache expiry, removes the manual SW version | **Do**                                         |
| One cached club timeline + stored tournament outcomes                                                                            | S–M                         | Fixes B5; unlocks cheap profiles and badges           | **Do**                                         |
| Pairings in tables (`TournamentRounds`, `RoundEntries`) instead of `meta` JSON                                                   | ~400 lines + data migration | Removes the B2 class of bugs, cascades, uniqueness    | **Later**; first a locking `mutateMeta` helper |
| Split `LiveTournament.jsx` into TV/phone boards + hooks                                                                          | ~0.5 day                    | Independent layouts                                   | Optional                                       |
| Game-specific badge/deck rules into the game registry                                                                            | M                           | New games without touching badges/summary             | 0.0.10 did this for decks; badges later        |
| Split `messages.js` per language (lazy-load the other one)                                                                       | 2–3 h                       | ~90 KB less up front                                  | Optional                                       |
| i18n library, CSS framework, standings in SQL                                                                                    | days                        | Mostly preference at club size                        | **Skip**                                       |

## Suggested order

1. **0.0.11 (fixes):** B1, B2, paired-table delete, cut size, VP band, PATCH guards, `/games/:id`
   visibility, report lock, B3 (`useApi`), key pages by id, push fixes, `render-env.py`.
2. **0.1.0 (as planned) + cleanup:** CSV export, undo; split `Tournament.jsx`; dead keys/CSS;
   stats helpers; `vite-plugin-pwa` + fonts; club timeline cache; Athens time everywhere;
   security headers.

## Still open after 0.0.11

- Pairings still live in the tournament's `meta` JSON (now always changed under a row lock).
- `withRankChange` and the home "today" use rolling 12-hour windows rather than club nights.
- The club-games cache checks a fingerprint (4 small queries) on every request; switch to a
  short interval or explicit invalidation if history grows a lot.
- A rotated push subscription is saved again only when Account is opened.
- `badges.count` (Greek only) and `game.points` (English only) are plural in one language.
