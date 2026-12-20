const express = require('express');
const { z } = require('zod');
const { optionalAuth, requireRoles } = require('../../middleware/optionalAuth.middleware');
const { successResponse, errorResponse } = require('../../utils/apiResponse.utils');
const { HttpError } = require('./scoreboard.errors');
const { env } = require('../../config/env');
const { listGames, tournamentRulesFor, SHAPES } = require('./games');
const { ScoreboardPlayer } = require('../../models');
const schemas = require('./scoreboard.schemas');
const club = require('./services/club.service');
const cards = require('./services/cards.service');
const leaderboards = require('./services/leaderboards.service');
const games = require('./services/games.service');
const tournaments = require('./services/tournaments.service');
const players = require('./services/players.service');
const challenges = require('./services/challenges.service');
const decks = require('./services/decks.service');
const push = require('./services/push.service');
const {
    serializePlayer,
    MEMBER_ROLES,
    ADMIN_ROLES,
    isEditor,
    isScoreboardAdmin,
} = require('./services/shared');

const router = express.Router();
// Members record games and run tournaments (only their own can be changed);
// scoreboard admins manage everything, including leaderboards and logins.
const editor = requireRoles(...MEMBER_ROLES);
const admin = requireRoles(...ADMIN_ROLES);
const idParam = z.coerce.number().int().positive();
// The scoreboard app's address (for links in calendar files), from the allowed origins.
const SCOREBOARD_ORIGIN =
    env.CORS_ORIGINS.find((origin) => new URL(origin).hostname.startsWith('scoreboard.')) || null;
// Any logged-in user: player reports and tournament sign-up.
const loggedIn = (req, res, next) =>
    req.user
        ? next()
        : res.status(401).json({ success: false, message: 'Authentication required' });

const handle =
    (fn, { status = 200, message = 'OK' } = {}) =>
    async (req, res, next) => {
        try {
            const data = await fn(req, res);
            // Handlers that send a file (calendar) answer themselves.
            if (res.headersSent) return undefined;
            return successResponse(res, data ?? null, message, status);
        } catch (error) {
            if (error instanceof HttpError) {
                return errorResponse(res, error.message, error.status);
            }

            if (error instanceof z.ZodError) {
                const issue = error.issues[0];
                const field = issue?.path?.join('.');
                return errorResponse(
                    res,
                    field ? `${field}: ${issue.message}` : 'Invalid request',
                    400
                );
            }

            return next(error);
        }
    };

const id = (req, key = 'id') => idParam.parse(req.params[key]);

router.use(optionalAuth);
router.get(
    '/players/:id/decks',
    handle((req) => decks.listDecks(id(req), req.user))
);
router.post(
    '/players/:id/decks',
    handle((req) => decks.saveDeck(req, id(req), null, req.body), { status: 201 })
);
router.get(
    '/players/:id/decks/:deckId',
    handle((req) => decks.getDeck(id(req), id(req, 'deckId'), req.user))
);
router.put(
    '/players/:id/decks/:deckId',
    handle((req) => decks.saveDeck(req, id(req), id(req, 'deckId'), req.body))
);

router.get(
    '/meta',
    handle(() => ({
        // Each format carries the tournament structures and scoring that suit it.
        games: listGames().map((game) => ({
            ...game,
            formats: game.formats.map((format) => ({
                ...format,
                tournamentRules: tournamentRulesFor(game.id, format.id),
            })),
        })),
        shapes: SHAPES,
    }))
);

router.get(
    '/me',
    handle(async (req) => {
        if (!req.user) {
            return { user: null, player: null, canEdit: false };
        }

        const player = await ScoreboardPlayer.findOne({ where: { userId: req.user.id } });
        return {
            user: { id: req.user.id, role: req.user.role },
            player: serializePlayer(player),
            canEdit: isEditor(req.user),
            isAdmin: isScoreboardAdmin(req.user),
        };
    })
);

router.put(
    '/me/password',
    editor,
    handle((req) => players.changeOwnPassword(req, schemas.passwordChangeSchema.parse(req.body)), {
        message: 'Password changed',
    })
);

// Club (the app serves a single club)
router.get(
    '/club',
    handle((req) => club.getOverview(req.user))
);
router.get(
    '/club/player-of-month',
    handle((req) => club.getPlayerOfMonth(req.user))
);
router.patch(
    '/club',
    admin,
    handle((req) => club.updateClub(req, schemas.clubUpdateSchema.parse(req.body)))
);
router.get(
    '/standings',
    handle((req) =>
        leaderboards.getCombinedStandings(req.user, schemas.standingsQuerySchema.parse(req.query))
    )
);

// Card and catalog lookups for the game entry form
router.get(
    '/cards/mtg/commanders',
    handle((req) => cards.searchCommanders(schemas.cardSearchSchema.parse(req.query).q))
);
router.get(
    '/cards/mtg/search',
    handle((req) => cards.searchMtgCards(schemas.cardSearchSchema.parse(req.query).q))
);
router.get(
    '/cards/mtg/named',
    handle((req) => cards.getMtgCard(schemas.cardSearchSchema.parse(req.query).q))
);
router.get(
    '/cards/fab/heroes',
    handle((req) => {
        const query = schemas.cardSearchSchema.parse(req.query);
        return cards.searchFabHeroes(query.q, query.format);
    })
);

// Leaderboards
router.get(
    '/leaderboards/by-slug/:leaderboardSlug',
    handle((req) =>
        leaderboards.getLeaderboard(
            req.params.leaderboardSlug,
            req.user,
            schemas.pageQuerySchema.parse(req.query)
        )
    )
);
router.get(
    '/leaderboards/by-slug/:leaderboardSlug/games',
    handle((req) =>
        leaderboards.listLeaderboardGames(
            req.params.leaderboardSlug,
            req.user,
            schemas.pageQuerySchema.parse(req.query)
        )
    )
);
router.get(
    '/leaderboards/:id/suggestions',
    editor,
    handle((req) => leaderboards.getSuggestions(id(req)))
);
router.get(
    '/leaderboards/:id/recent',
    editor,
    handle((req) => leaderboards.getRecent(id(req)))
);
router.post(
    '/leaderboards',
    admin,
    handle(
        (req) =>
            leaderboards.createLeaderboard(req, schemas.leaderboardCreateSchema.parse(req.body)),
        {
            status: 201,
            message: 'Leaderboard created',
        }
    )
);
router.patch(
    '/leaderboards/:id',
    admin,
    handle((req) =>
        leaderboards.updateLeaderboard(
            req,
            id(req),
            schemas.leaderboardUpdateSchema.parse(req.body)
        )
    )
);

router.delete(
    '/leaderboards/:id',
    admin,
    handle((req) => leaderboards.deleteLeaderboard(req, id(req)), {
        message: 'Leaderboard deleted',
    })
);

// Games
router.get(
    '/games/:id',
    handle((req) => games.getGameDetail(id(req), req.user))
);
router.post(
    '/games',
    editor,
    handle((req) => games.createGame(req, schemas.gameCreateSchema.parse(req.body)), {
        status: 201,
        message: 'Game recorded',
    })
);
router.put(
    '/games/:id',
    editor,
    handle((req) => games.updateGame(req, id(req), schemas.gameUpdateSchema.parse(req.body)))
);
// Players report their own tournament table; another player at it confirms or disputes.
router.post(
    '/games/:id/report',
    loggedIn,
    handle((req) => games.reportResult(req, id(req), schemas.gameReportSchema.parse(req.body)), {
        message: 'Result reported',
    })
);
router.post(
    '/games/:id/report/confirm',
    loggedIn,
    handle((req) => games.confirmReport(req, id(req)), { message: 'Result confirmed' })
);
router.post(
    '/games/:id/report/dispute',
    loggedIn,
    handle(
        (req) =>
            games.disputeReport(req, id(req), schemas.reportDisputeSchema.parse(req.body || {})),
        { message: 'Result disputed' }
    )
);
router.delete(
    '/games/:id',
    editor,
    handle((req) => games.deleteGame(req, id(req)), { message: 'Game deleted' })
);

// Tournaments
router.get(
    '/tournaments/:id',
    handle((req) => tournaments.getTournament(id(req), req.user))
);
router.get(
    '/tournaments/:id/calendar.ics',
    handle(async (req, res) => {
        const ics = await tournaments.tournamentCalendar(id(req), req.user, SCOREBOARD_ORIGIN);
        res.set('Content-Type', 'text/calendar; charset=utf-8')
            .set('Content-Disposition', `attachment; filename="tournament-${id(req)}.ics"`)
            .send(ics);
    })
);
// Phone notifications for live tournaments.
router.get(
    '/push',
    handle(() => push.pushConfig())
);
router.post(
    '/push/subscriptions',
    loggedIn,
    handle((req) => push.subscribe(req.user, schemas.pushSubscriptionSchema.parse(req.body)))
);
router.delete(
    '/push/subscriptions',
    loggedIn,
    handle((req) => push.unsubscribe(req.user, schemas.pushEndpointSchema.parse(req.body).endpoint))
);
router.post(
    '/tournaments/:id/remind',
    editor,
    handle((req) => push.remindRound(req.user, id(req)))
);
// Players join and leave tournaments that are open for sign-up.
router.post(
    '/tournaments/:id/signup',
    loggedIn,
    handle((req) => tournaments.joinTournament(req, id(req)), { message: 'Joined' })
);
router.delete(
    '/tournaments/:id/signup',
    loggedIn,
    handle((req) => tournaments.leaveTournament(req, id(req)), { message: 'Left' })
);
router.post(
    '/tournaments',
    editor,
    handle(
        (req) => tournaments.createTournament(req, schemas.tournamentCreateSchema.parse(req.body)),
        { status: 201, message: 'Tournament created' }
    )
);
router.patch(
    '/tournaments/:id',
    editor,
    handle((req) =>
        tournaments.updateTournament(req, id(req), schemas.tournamentUpdateSchema.parse(req.body))
    )
);
router.post(
    '/tournaments/:id/pair',
    editor,
    handle((req) => tournaments.pairNextRound(req, id(req)))
);
router.delete(
    '/tournaments/:id/pair',
    editor,
    handle((req) => tournaments.unpairRound(req, id(req)))
);
router.post(
    '/tournaments/:id/entries',
    editor,
    handle((req) =>
        tournaments.updateEntries(req, id(req), schemas.tournamentEntriesSchema.parse(req.body))
    )
);
router.delete(
    '/tournaments/:id',
    editor,
    handle((req) => tournaments.deleteTournament(req, id(req)), { message: 'Tournament deleted' })
);

// Players
router.get(
    '/players',
    handle((req) =>
        players.searchPlayers(req.user, {
            q: typeof req.query.q === 'string' ? req.query.q.slice(0, 60) : undefined,
        })
    )
);
router.get(
    '/rivalry/:a/:b',
    handle((req) =>
        players.getRivalry(
            req.params.a,
            req.params.b,
            req.user,
            schemas.rivalryQuerySchema.parse(req.query)
        )
    )
);
router.get(
    '/players/:username',
    handle((req) => players.getPlayerProfile(req.params.username, req.user))
);
router.get(
    '/players/:username/summary',
    handle((req) =>
        players.getPlayerSummary(req.params.username, req.user, {
            year: z.coerce.number().int().min(2000).max(2100).optional().parse(req.query.year),
        })
    )
);
router.post(
    '/players',
    editor,
    handle((req) => players.createPlayer(req, schemas.playerCreateSchema.parse(req.body)), {
        status: 201,
        message: 'Player created',
    })
);
router.patch(
    '/players/:id',
    editor,
    handle((req) => players.updatePlayer(req, id(req), schemas.playerUpdateSchema.parse(req.body)))
);
router.delete(
    '/players/:id',
    editor,
    handle((req) => players.deletePlayer(req, id(req)), { message: 'Player deleted' })
);
router.put(
    '/players/:id/account',
    admin,
    handle((req) => players.setPlayerAccount(req, id(req), schemas.accountSchema.parse(req.body)))
);
router.delete(
    '/players/:id/account',
    admin,
    handle((req) => players.removePlayerAccount(req, id(req)))
);
router.post(
    '/players/:id/account/password-reset',
    admin,
    handle((req) => players.createPlayerPasswordReset(req, id(req)), {
        message: 'Password reset code generated',
    })
);

// Club challenges: anyone sees them, admins set them.
router.get(
    '/challenges',
    handle((req) =>
        challenges.listChallenges(req.user, schemas.challengeQuerySchema.parse(req.query))
    )
);
router.get(
    '/challenges/:id',
    handle((req) => challenges.getChallenge(id(req), req.user))
);
router.post(
    '/challenges',
    admin,
    handle((req) => challenges.createChallenge(req, schemas.challengeSchema.parse(req.body)), {
        status: 201,
        message: 'Challenge created',
    })
);
router.patch(
    '/challenges/:id',
    admin,
    handle((req) =>
        challenges.updateChallenge(req, id(req), schemas.challengeUpdateSchema.parse(req.body))
    )
);
router.delete(
    '/challenges/:id',
    admin,
    handle((req) => challenges.deleteChallenge(req, id(req)), { message: 'Challenge deleted' })
);

// Audit log
router.get(
    '/audit',
    admin,
    handle((req) => players.listAudit(schemas.pageQuerySchema.parse(req.query)))
);

module.exports = router;
