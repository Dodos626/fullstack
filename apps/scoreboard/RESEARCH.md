# Research: similar apps, the club, and UX (Dec 2026)

Background for the roadmap. Sources are listed at the end of each section.

## The club: Λέσχη Φίλων Φανταστικού Πτολεμαΐδας

What can be confirmed from public sources:

- A non-profit association (σύλλογος), not a shop. Registered at Κανάρη 5, Πτολεμαΐδα; in 2018 the
  clubhouse was at Πτολεμαίων 16. First reported in the press in March 2018.
- 2018 activities: board games, comics, films, series, anime, video games, competitions with prizes,
  open to ages 7+ and to non-members. "Λειτουργούμε καθημερινά σαν μια παρέα."
- 2022–2024: organises the Contraxx open-air electronic music festival (ticketed via ComeTogether).
- Public tone is Greek, warm and informal ("παρέα", "Ελάτε να μοιραστούμε").
- Not found online: MTG or Flesh and Blood events (the nearest official store is The Lab, Σκύδρα),
  membership fees, social media pages, weekly schedule.

What this means for the app: Greek first; families and first-timers matter; board games are as
important as cards; events and prizes fit how the club already works. Check with the club which
nights they play MTG/FaB and whether they want event sign-ups.

Sources: e-ptolemeos.gr (2018 feature, 2024 Contraxx article), kozan.gr/archives/97636 and /417836,
cometogether.live organiser page, locator.wizards.com.

## What similar apps do

| App                         | Standout features                                                                                                                                                                               | Look                             |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| **BG Stats**                | Score sheets per game, play timer, start-player picker, share images (3×3, "stats-o-graphic"), send a play to other players by QR                                                               | Native, chart-heavy tabs         |
| **NemeStats**               | Badges that move between players: _Nemesis/Minion_, _Champion_ of each game; tiered achievements; "recently unlocked" feed                                                                      | Web, tables                      |
| **Tabletales**              | Logs a whole _night_ (who came, all games, photos); guests claim games later; share cards to group chat                                                                                         | Mobile cards                     |
| **Playgroup.gg**            | 1-minute pod log incl. win condition and "went infinite"; fun/salt rating; ELO; **Playscore** league points (+2 kill, +1 first blood, −2 infinite…); activity heatmap; year Rewind; Discord bot | Dark, teal accent dashboards     |
| **Castlog**                 | 30-second match log; life counter with QR sync; leagues (ELO/points/RPG XP); **game-night RSVP, waitlist, check-in, suggested 3–5 player tables**, WhatsApp text, .ics                          | Dark mobile                      |
| **EDH Playgroup** (Discord) | Seasons ranked by Wilson score; achievements; **Season Wrapped** carousel; season awards page                                                                                                   | Discord embeds + web             |
| **MTG Super League**        | Placement points plus tick-box bonus achievements per pod (capped ~3/game); 112 achievement ideas                                                                                               | Web                              |
| **Lotus**                   | Life counter 2–10 players; cast to TV; shareable game recap link with life graph                                                                                                                | Full-screen rotated player cards |
| **TopDeck.gg**              | Commander pod pairings (Swiss/power/random), 3- or 5-pods for odd counts, pod-confirmed self-reporting, minimum games to appear in standings                                                    | Web tournament tool              |
| **FaB Stats**               | Hero mastery tiers, 30 achievements, weekly/monthly boards with ranked borders, Versus page with verdict text, kudos, "On this day"                                                             | Playful, share cards             |
| **Fabrary**                 | Hero win rates incl. going first vs second                                                                                                                                                      | Meta dashboards                  |

Common look: dark theme, one accent colour, cards, big numbers, playful extras (ranked borders,
verdict text, defeat messages), and share images.

## Feature ideas

Effort: S small, M medium, L large. ★ = top 10 for this club.

### A. At the table on game night

- ★ **Faster pod entry** — "last pod" button, players who played tonight first, each player's last
  commander pre-filled, Save in ~6 taps. _(Playgroup, Castlog)_ — S/M
- ★ **Game-night check-in and auto tables** — tick who's here, get suggested pods of 3–5. _(Castlog,
  TopDeck)_ — M
- **Win type, first player, eliminations** on Commander games. _(Playgroup, EDH Playgroup)_ — S
- **Start-player picker / dice / random board game picker.** _(BG Stats, Lotus)_ — S
- **Play timer.** _(BG Stats)_ — S
- **Commander life counter that saves the result** (commander damage, poison, TV mode). _(Lotus,
  Castlog)_ — L
- **FaB: went first, life left.** _(Fabrary)_ — S

### B. Seasons, leagues and events

- ★ **Seasons** — monthly/quarterly standings with a champion; all-time kept. — M
- ★ **Bonus achievements in pod results** (first blood, comeback win, new deck…), capped per game.
  _(MTG Super League, Playscore)_ — M
- **Pod pairings and top-cut pod** for Commander events. _(TopDeck)_ — M
- **Minimum games before ranking** ("Unranked 2/5"). _(TopDeck)_ — S
- **Players report their own result, pod confirms.** _(TopDeck, BCP)_ — M

### C. Stats and fun

- ★ **Achievements / badges** with tiers (first win, 5-streak, 10 commanders played). _(NemeStats,
  FaB Stats)_ — M
- ★ **Moving titles**: Champion of each commander/board game, current Nemesis. _(NemeStats)_ — S
- ★ **Share images** of a result, profile or standings for Viber/Instagram. _(BG Stats, FaB Stats)_ — M
- ★ **Year / Season Wrapped** carousel per player. _(EDH Playgroup, Playgroup)_ — M
- **Commander/hero mastery tiers.** _(FaB Stats)_ — S
- **Meta pages**: colour identity win rates, seat win rates, faction win rates. _(Castlog, Fabrary)_ — M
- **Versus extras**: verdict text, common opponents. _(FaB Stats)_ — S
- **Activity heatmap, "On this day".** _(Playgroup, FaB Stats)_ — S
- **Fun / salt vote** after a game. _(Playgroup)_ — S

### D. Community

- ★ **Event sign-ups** — RSVP, waitlist, minimum players, calendar file, Viber/WhatsApp text.
  _(Castlog)_ — M
- **Activity feed** — games, badges unlocked, records broken. _(FaB Stats, NemeStats)_ — S
- **Kudos** (good sport, most fun opponent). _(FaB Stats)_ — S
- **Game-night photos.** _(Tabletales)_ — M
- **Viber/Discord posting** of results and standings. _(Playgroup)_ — M

### E. Admin and data

- ★ **Saved decks per player**, import from Moxfield/Archidekt. _(Castlog, EDH Playgroup)_ — M
- **Guest players** created from the record sheet, claimed later. _(Tabletales, Playgroup)_ — S
- **CSV export / backup.** _(NemeStats, BG Stats)_ — S

## UX improvements for this app

In order of impact:

1. **Recording a pod is too slow.** Four place dropdowns, a long list of player chips, and a
   commander search per player every time. Keep the dropdowns (needed for ties) but add a quick
   "tap in finishing order" mode and a "winner only" shortcut; show last pod / tonight's players
   first; pre-fill each player's last commander; put Players → Result → Save first and fold
   commanders, turns, date and notes into "Details". Goal: a 4-player pod in under 20 seconds.
2. **No safety net when saving.** Add Undo / Edit / Rematch to the "Game saved" toast, warn before
   closing a sheet with data in it, keep a local draft.
3. **No installable app.** Add a PWA manifest and offline cache, queue saves when Wi-Fi drops, keep
   the screen awake on the TV view and while recording.
4. **TV view isn't built for a TV.** Names get cut off, small text, standings run off screen. Add a
   TV mode: big table numbers and first names, full-width timer that changes colour near the end,
   paging standings, flash on new results, larger QR code that leads to "find your table".
5. **Leaderboards don't show you.** Highlight your row, show "2 pts behind Eleni", ▲/▼ since last
   game night, "T1" for ties. Add small boards (tonight, this month, most games) so more people are
   near the top.
6. **New people have nowhere to start.** The Account page is only a login form. Add a "New here?"
   card (game nights, how to join, contact), a welcome badge for a first game, friendlier empty
   states, "Unranked (2/5)" instead of last place, and natural Greek copy for all of it.
7. **First-timers can't be added at the table.** Allow creating a guest player from the record
   sheet with just a name.

Sources: ui-ux-pro-max quick reference (touch targets, progressive disclosure, undo support,
sheet dismiss confirm, form autosave); WCAG 2.2 3.3.7 Redundant Entry; web.dev Screen Wake Lock;
Yu-kai Chou on leaderboards; JMIR Serious Games 2021 (PMC8097522) on micro leaderboards;
competitor pages listed above (bgstatsapp.com, nemestats.com, tabletales.gg, playgroup.gg,
castlog.gg, edhplaygroup.app, mtgsl.cloud, topdeck.gg, fabstats.net).

## Suggested order

1. Faster pod entry + Undo/Rematch + guest players (UX 1, 2, 7)
2. Win type / first player / eliminations, saved decks
3. Seasons, "you" on leaderboards, unranked until N games
4. Achievements, Champion/Nemesis titles, share images
5. PWA + wake lock + TV mode
6. Game-night check-in and auto pods, event sign-ups
7. Year Wrapped, meta pages, activity feed
