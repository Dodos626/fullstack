# Scoreboard Roadmap

Public scoreboards, tournament history and player stats for Λέσχη Φίλων Φανταστικού, served at
`scoreboard.<APP_DOMAIN>` (production: `scoreboard.chlktheo.com`). Built mobile-first; the original
brief is in [README](./README).

## Decisions

| Topic       | Decision                                                                                                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stack       | Vite + React Router SPA in `apps/scoreboard`, API in the main Express backend                                                                                                                                             |
| Visibility  | Everything is public to read; writing needs a login                                                                                                                                                                       |
| Roles       | `scoreboard_admin` and site `admin` manage everything (leaderboards, logins, roles, anyone's games); `scoreboard` members record games, run tournaments, add players, and change or delete only what they created         |
| Players     | Site-wide: first name, last name, unique username. Optional login, given by an admin                                                                                                                                      |
| Login       | Username **or** email + password. Email is optional on accounts                                                                                                                                                           |
| Game shapes | 1v1, free-for-all pods, teams, co-op                                                                                                                                                                                      |
| Ranking     | Points configured per leaderboard; win %, record, form and streaks shown alongside                                                                                                                                        |
| Tournaments | Manual: rounds, tables and results entered by members; no automatic pairings yet                                                                                                                                          |
| Board games | One leaderboard covers many titles; each game records the title and standings filter by it                                                                                                                                |
| Languages   | English and Greek, switchable, defaults to the device language                                                                                                                                                            |
| One club    | The app serves only Λέσχη Φίλων Φανταστικού. No place pages or URLs; leaderboards live at `/<slug>`. The club is still one row in `ScoreboardPlaces` (see `services/club.service.js`) so several clubs could return later |
| Main games  | Magic (Commander first), Flesh and Blood (Classic Constructed, Blitz), board games                                                                                                                                        |
| Card data   | MTG commanders from Scryfall (free, no key, cached a day). FaB heroes from the open `the-fab-cube/flesh-and-blood-cards` data, bundled in the backend                                                                     |
| Board games | Built-in catalog of ~50 titles with factions and score names; any other title can be typed. BoardGameGeek was skipped (needs an approved app + token, non-commercial licence)                                             |

## Phase 1 — Base platform ✅ (done)

**Backend** (`backend/modules/scoreboard`)

- [x] Migrations: places, players, place registrations, leaderboards (with tags and points),
      tournaments, tournament entrants, games, game participants, audit log
- [x] `scoreboard` role and optional email on `Users`; login by username or email
- [x] Game definition registry (`games/mtg.js`, `games/boardgame.js`) with formats, allowed shapes,
      default points, tournament types, and per-game / per-player extra fields
- [x] Result validation for every shape (winners, placements, ties, teams, co-op outcome)
- [x] Standings, win rate, last-5 form, current and best streak, head-to-head, per-field stats
      (commanders, decks, colours, board game titles, factions)
- [x] Combined standings across selected leaderboards or by tag
- [x] Audit log with before/after values for every change
- [x] Public read endpoints, member-only writes, admin-only login management
- [x] Unit tests for results, stats, game definitions and login validation
- [x] Demo seed data (two places, eight players, Commander/FNM/Draft/board game history, a live FNM)

**Frontend** (`apps/scoreboard`)

- [x] Places → place (leaderboards, players, recent games, live tournaments) → leaderboard
      (podium, standings, history with filters, tournaments, stats)
- [x] Combined standings by tag or by picked leaderboards
- [x] Player profile: overall record, streaks, per-leaderboard rank, head-to-head, favourites,
      recent games
- [x] Tournament page with round controls, round timer, entrants, drop/re-enter, tables per round
- [x] Full-screen live view for a TV, auto-refreshing every 10 seconds, with a QR code
- [x] Tap-first "record game" sheet: pick players, tap the winner or the finishing order, extra fields
      with suggestions of previously used values
- [x] Member tools: create/edit places, leaderboards, players, registrations; activity log
- [x] Admin tools: give a player a login, reset the password, remove the login
- [x] English/Greek, bottom tab bar, bottom sheets, large tap targets

## Phase 1.5 — One club, MTG / FaB / board game depth ✅ (done)

- [x] Single club: home page is the club (live tournaments, leaderboards filtered by game, recent
      games); places, place registrations and place URLs removed. Migration
      `20261216000000-scoreboard-single-club` merges any other places' leaderboards into the club
- [x] Commander picker searching Scryfall, with card art and colour identity; picking a commander
      (and partner / background) fills in the deck colours
- [x] Commander bracket (1 Exhibition … 5 cEDH) per player, with stats
- [x] Flesh and Blood game: Classic Constructed and Blitz (1v1, 3/1/0), Armory/Skirmish/ProQuest
      events, hero picker filtered by format. Regenerate heroes after a set release:
      `node scripts/generate-fab-heroes.js` (in `backend`)
- [x] Board game catalog (`backend/modules/scoreboard/games/catalog/boardgames.js`): title picker,
      factions/characters per title, per-player end score named per game (VP, glory, fame…)
- [x] Themes (Night map, Card table, Parchment) and backgrounds (Map, Hex board, Cards & dice, Plain),
      chosen on the Account page and stored per device. Tokens in `src/styles/global.css`;
      background patterns are single-colour SVG masks in `public/backgrounds/`, tinted by the theme.
      A photo at `public/map-background.jpg` replaces the drawn map.
- [x] SVG icon set (`src/components/Icon.jsx`), no emoji icons; game types pick an icon in
      `src/games/presentation.js`

**Platform**

- [x] Docker Compose dev service on `scoreboard.lvh.me:5176`
- [x] Production build stage and Caddy site `scoreboard.{$APP_DOMAIN}`, CORS entry
- [x] Listed on the portfolio Apps page

**Remaining manual step for production:** add a DNS A record for `scoreboard` pointing at the server
(same as `gamefinder`), then push to `main`.

## Phase 1.6 — Game-night UX, badges, sharing ✅ (done)

Based on [RESEARCH.md](./RESEARCH.md).

- [x] Faster game entry: "same players again", today's players and regulars first, each player's
      last commander/hero/faction pre-filled, tap-in-finishing-order (with "winner only", dropdowns
      kept for ties), details folded away, one-line result summary above Save
- [x] Undo and Rematch on the "Game saved" toast; confirm before discarding a half-entered game
- [x] Add a first-time player from the record sheet with just a name
- [x] Standings: your row highlighted, "You: #5 · 2 pts behind Eleni", ▲/▼ since last game night,
      shared ranks as T2, players unranked until 3 games
- [x] Visitors: "New here?" card with "find yourself" search on the Account page
- [x] Badges per game type (general, MTG, FaB, board games) with tiers and progress
- [x] Year in review per player, shareable as an image
- [x] Share images for tournament results and games
- [x] Installable app (PWA), offline reading, games saved offline sync later, screen kept awake
- [x] TV mode for the live tournament view

## Phase 1.7 — Tournament structures ✅ (done)

Engine: `backend/modules/scoreboard/scoreboard.tournament.js` (pure, unit tested).
Config is stored in `ScoreboardTournaments.meta` (structure, scoring, rounds, cut, pairings).

- [x] Swiss 1v1 (FNM, constructed, draft, sealed; FaB Armory/Skirmish/ProQuest): random round 1,
      then paired within point groups, no rematches (backtracking search), bye to the
      lowest-ranked player without one; recommended rounds from the MTR table
- [x] MTR scoring and tiebreakers: win 3 / draw 1, bye = 2-0 win, OMW%, GW%, OGW% with 1/3 floor
- [x] Flesh and Blood scoring: win 1, tiebreakers CMP, MLP, opponents' MLP and CMP
- [x] Commander pods: pods of 4 (3 when needed, 5 for exactly five), random round 1, then by
      points with swaps to avoid repeat opponents; seats assigned; cEDH scoring (5/1/0,
      opponent win % with 0.20 floor) or casual placement points (4/3/2/1)
- [x] Top cut: 1v1 top 2/4/8 (1v8, 4v5, 2v7, 3v6), pods top 4 (final pod) or top 16 (four pods
      then a final); winners advance automatically
- [x] Tournament page: "Pair round N", tap a table to report 2-0 / 2-1 / 1-1 or pod places,
      re-pair an untouched round, tiebreaker table; TV view shows "Round 2 of 3", seats, byes

## Phase 1.9 — First-use tips ✅ (done)

- [x] Pointer tour on the main tabs, by role: visitor (Club, Players, Account), member
      (+ Record, Add, "you can edit what you created"), admin (Manage, New leaderboard).
      Steps whose button isn't on screen are skipped; never shown on Account or over a sheet
- [x] ✕ / Esc / Done marks a tour seen; "Skip all tips" turns off every tip, including future
      ones; Account → "Show tips again" resets. Saved per device (`scoreboardTips` in
      localStorage), no backend
- [x] One-line tip strip at the top of the record sheet, gone after ✕ or the first saved game
- [x] Tour code loads only when a tour is due (`src/tour/`)
- [x] Hints the first time something appears: Undo / Rematch on the first "Game saved" toast,
      the Tonight cards, and a 4-step guide on the organiser's first running tournament.
      At most one tip per page visit (a hint for what you just did may follow)
- [x] Member tour ends with "Record a game"; visitor tour points at a real leaderboard card
- [x] Account → Guides replays one guide (app, recording, tournament, admin), even after
      "Skip all tips"; "Show all tips again" resets everything
- [x] "What's new" bubbles: add a `kind: 'news'` entry in `tour/steps.js`; tips are versioned,
      so bumping `version` shows a changed tip again. New users skip older news
- [x] Bubble arrow pointing at the target, step dots, swipe left/right on phones
- [x] Page guides the first time a page is opened: Account (theme, background, language,
      password, guides; not right after logging in there), leaderboard, player profile,
      head-to-head (picker and result), Manage for admins; "Install as an app" tip on phones
      outside the installed app (Android prompt, iPhone/menu instructions otherwise)
- [x] "What's new" pop-up once per release for returning users, listing every change since
      their last visit, filtered by role and device, with "Show me" starting the guide

### Announcing a release (how to)

1. Add a guide for the feature in `src/tour/steps.js` if it needs one (mark the elements
   with `data-tour="…"`), with texts under `tour.<id>` in `src/i18n/messages.js` (en + el).
2. Add `{ version: <next>, items: [...] }` at the end of `src/tour/releases.js`. Each item:
   `{ id, icon, audience?, guide?, to?, phone? }`, texts under `whatsNew.items.<id>`.
3. Returning users see one "What's new" pop-up on their next visit to a main tab; new
   users don't. "Skip all tips" also hides What's new.
4. To show a changed guide again, bump its `version` in `steps.js`.

## Phase 1.8 — Navigation and fewer taps ✅ (done)

- [x] Desktop (≥1024px) sidebar: Record game, Club, Players, Head-to-head, Combined, live
      tournaments, leaderboards, "Add" (tournament, player, leaderboard), Manage, Account
- [x] Phones: centre "+" in the tab bar opens Record game from any page; "Add" shortcuts at the
      top of Manage
- [x] Record sheet: winner-only by default when placement points only reward 1st (Commander),
      jumps to the result once the lineup is complete, footer says what is missing and disables
      Save until it is complete, pre-filled decks shown on each player, instant local search
      with "Add “name” as a new player", a third 1v1 pick replaces the second
- [x] "Tonight" rematch cards on Home; "Game saved" toast moved to the bottom (thumb reach)
- [x] Tabs, history page, filters and player search kept in the URL, so Back restores them
- [x] "⋯" page menu in the top bar for Edit / Delete / Share / TV view / less common actions;
      tournament page shows one main action and opens the next unreported table after a result
- [x] In-app confirm dialog instead of `window.confirm`; Back never leaves the app
- [x] Any change refreshes open screens in the background (`api` mutations bump a data version)

## Phase 2 — Running events (next)

- [ ] Round robin generator for small groups
- [ ] Players can report their own table result; a member confirms it
- [ ] Real-time updates over the existing Socket.IO server instead of polling

## Phase 3 — Richer stats and games

- [ ] League (replaces seasons): to be designed with the club

- [ ] Win rate per commander, per colour identity, per archetype, across the whole site
- [ ] Rating (Elo/Glicko for 1v1, multiplayer TrueSkill-style for pods) computed from stored results
- [ ] MTG: how the game was won (combat, commander damage, combo, alt-win), turn order / who went first, saved decks per player
- [ ] FaB: who went first, life remaining, matchup table (hero vs hero)
- [ ] Board game catalog: more titles and covers (BoardGameGeek needs an approved app and token)
- [ ] More games through the registry: Pokémon TCG, Lorcana, Warhammer, chess
- [ ] "Leaderboard of leaderboards": most active player, most wins across the club

## Phase 4 — Community and polish

- [ ] CSV export of a leaderboard or a tournament
- [ ] Players claim their profile and edit their own name/photo
- [ ] Event calendar and sign-ups for upcoming tournaments
- [ ] Undo for recent changes from the activity log
- [ ] Database-backed API tests and browser tests for the main flows

## Adding a new game

1. Create `backend/modules/scoreboard/games/<id>.js` with `formats`, `tournamentKinds`, `gameFields`
   and `participantFields` (see `mtg.js`, or `catan.js` for a game decided by victory points),
   then add it to `games/index.js`.
    - A leaderboard records only its format's default game shape; mark a format `flexible` to let
      each game pick (generic board games).
    - `scored` decides the order from each player's points; `tournament` sets table sizes, rounds
      and points by place for its tournaments; `formats` on a tournament kind limits it to those
      leaderboard formats.
2. Optionally add an icon, colour and logo in `apps/scoreboard/src/games/presentation.js`.

## Versions

The app is versioned (0.0.1 first). Each update adds an entry to `src/tour/releases.js` and
shows "What's new" for it; see `AGENTS.md` at the repository root.

No migration is needed: extra fields are stored as JSON and the frontend renders their inputs and
stats from the definition.

## Local development

```bash
docker compose up --build              # db, backend, frontend, gamefinder, scoreboard
docker compose exec backend npm run db:seed
```

- App: http://scoreboard.lvh.me:5176
- Member demo login: `theo` / `Member123!`
- Admin demo login (local only): `admin@example.com` / `Admin123!` (can also manage player logins)
