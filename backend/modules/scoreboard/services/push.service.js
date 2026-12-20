// Sends phone notifications (Web Push) for live tournaments. Sending never throws: a
// failed notification must not break saving a result or pairing a round.
const webpush = require('web-push');
const { Op, QueryTypes } = require('sequelize');
const {
    sequelize,
    ScoreboardPushSubscription,
    ScoreboardPlayer,
    ScoreboardTournament,
    ScoreboardTournamentPlayer,
    ScoreboardGame,
} = require('../../../models');
const { env } = require('../../../config/env');
const { textFor, clockMessages, reminderMessages, dueClock } = require('../scoreboard.notify');
const { HttpError, notFound } = require('../scoreboard.errors');
const { canManage } = require('./shared');

// Keys come from the environment. Development without keys gets temporary ones, so the
// feature can be tried locally; phones must turn notifications on again after a restart.
let publicKey = env.VAPID_PUBLIC_KEY || null;
if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
} else if (env.NODE_ENV === 'development') {
    const keys = webpush.generateVAPIDKeys();
    webpush.setVapidDetails(env.VAPID_SUBJECT, keys.publicKey, keys.privateKey);
    publicKey = keys.publicKey;
} else {
    publicKey = null;
}

const enabled = () => Boolean(publicKey);

// The public key phones need to subscribe, or null when notifications are off.
const pushConfig = () => ({ enabled: enabled(), publicKey });

// An endpoint belongs to one browser on one device, so a subscription sent by another
// login on that device moves to it: the device changed hands, and the old login must stop
// getting notifications there. Unsubscribing only ever removes the caller's own.
const subscribe = async (user, { endpoint, keys, language }) => {
    const [row, created] = await ScoreboardPushSubscription.findOrCreate({
        where: { endpoint },
        defaults: { userId: user.id, endpoint, keys, language },
    });
    if (!created) await row.update({ userId: user.id, keys, language });
    return { subscribed: true };
};

const unsubscribe = async (user, endpoint) => {
    await ScoreboardPushSubscription.destroy({ where: { endpoint, userId: user.id } });
    return { subscribed: false };
};

// messages: [{ playerId, text: (t) => string, tag }] for one tournament.
const send = async (tournament, messages) => {
    if (!enabled() || !messages.length) return 0;
    try {
        const players = await ScoreboardPlayer.findAll({
            where: { id: { [Op.in]: [...new Set(messages.map((m) => m.playerId))] } },
            attributes: ['id', 'userId'],
        });
        const userOf = new Map(
            players.filter((p) => p.userId).map((player) => [player.id, player.userId])
        );
        const userIds = [...new Set(userOf.values())];
        if (!userIds.length) return 0;
        const subscriptions = await ScoreboardPushSubscription.findAll({
            where: { userId: { [Op.in]: userIds } },
        });
        let sent = 0;
        await Promise.all(
            messages.flatMap((message) =>
                subscriptions
                    .filter((sub) => sub.userId === userOf.get(message.playerId))
                    .map(async (sub) => {
                        const payload = JSON.stringify({
                            title: tournament.name,
                            body: message.text(textFor(sub.language)),
                            tag: message.tag,
                            url: `/tournaments/${tournament.id}`,
                        });
                        try {
                            await webpush.sendNotification(
                                { endpoint: sub.endpoint, keys: sub.keys },
                                payload,
                                { TTL: 15 * 60, urgency: 'high' }
                            );
                            sent += 1;
                        } catch (error) {
                            // The phone unsubscribed or the browser dropped the subscription.
                            if ([404, 410].includes(error.statusCode)) await sub.destroy();
                            else console.warn('Push failed:', error.statusCode || error.message);
                        }
                    })
            )
        );
        return sent;
    } catch (error) {
        console.warn('Push failed:', error.message);
        return 0;
    }
};

// Loads what the message builders need for a tournament, then sends.
// build: (tournament, entries) => messages
const notifyTournament = async (tournamentId, build) => {
    if (!enabled()) return 0;
    try {
        const tournament = await ScoreboardTournament.findByPk(tournamentId);
        if (!tournament || tournament.status !== 'live') return 0;
        const entries = await ScoreboardTournamentPlayer.findAll({
            where: { tournamentId },
            attributes: ['playerId', 'dropped'],
        });
        return await send(tournament, await build(tournament, entries));
    } catch (error) {
        console.warn('Push failed:', error.message);
        return 0;
    }
};

// Tables of the current round with seated players' names.
const roundTables = (tournament) =>
    ScoreboardGame.findAll({
        where: { tournamentId: tournament.id, round: tournament.currentRound },
        attributes: ['id', 'tableNumber', 'status', 'meta'],
        include: [
            {
                association: 'participants',
                attributes: ['playerId'],
                include: [{ association: 'player', attributes: ['firstName', 'lastName'] }],
            },
        ],
        order: [['tableNumber', 'ASC']],
    });

// Claims a clock message for a round, so only one server process sends it, once. What was
// sent is kept in the tournament's meta.notified under the round's end time (only the
// current one), so changing the timer starts fresh and restarts don't send it again.
const claimClock = async (tournament, key, kind) => {
    const rows = await sequelize.query(
        `UPDATE "ScoreboardTournaments"
         SET meta = jsonb_set(meta, '{notified}', jsonb_build_object(
             CAST(:key AS text),
             COALESCE(meta->'notified'->CAST(:key AS text), CAST('{}' AS jsonb))
                 || jsonb_build_object(CAST(:kind AS text), true)))
         WHERE id = :id AND status = 'live' AND "roundEndsAt" = :endsAt
           AND NOT COALESCE(jsonb_exists(meta->'notified'->CAST(:key AS text), :kind), false)
         RETURNING id`,
        {
            replacements: { id: tournament.id, key, kind, endsAt: tournament.roundEndsAt },
            type: QueryTypes.SELECT,
        }
    );
    return rows.length > 0;
};

// Round clock: checked every 30 seconds; live tournaments with a running timer get "5 minutes
// left" and "time's up" once per round.
const checkClocks = async (now = Date.now()) => {
    if (!enabled()) return;
    try {
        const running = await ScoreboardTournament.findAll({
            where: { status: 'live', roundEndsAt: { [Op.ne]: null } },
        });
        for (const tournament of running) {
            const key = String(new Date(tournament.roundEndsAt).getTime());
            const sent = tournament.meta?.notified?.[key] || {};
            const kind = dueClock({ roundEndsAt: tournament.roundEndsAt, now, sent });
            if (!kind || !(await claimClock(tournament, key, kind))) continue;
            await notifyTournament(tournament.id, async (fresh, entries) =>
                clockMessages(fresh, entries, kind, await roundTables(fresh))
            );
        }
    } catch (error) {
        console.warn('Round clock check failed:', error.message);
    }
};

// The organiser's "Remind" for the current round's tables without a result. Each table
// gets at most one reminder every three minutes, claimed in the game's meta.remindedAt so
// double taps, restarts and other server processes can't send it twice.
const REMIND_EVERY = 3 * 60_000;
const claimReminders = async (ids, now) => {
    if (!ids.length) return new Set();
    const rows = await sequelize.query(
        `UPDATE "ScoreboardGames"
         SET meta = jsonb_set(meta, '{remindedAt}', to_jsonb(CAST(:at AS text)))
         WHERE id IN (:ids) AND status <> 'completed'
           AND (meta->>'remindedAt' IS NULL
                OR CAST(meta->>'remindedAt' AS timestamptz) <= CAST(:before AS timestamptz))
         RETURNING id`,
        {
            replacements: {
                ids,
                at: new Date(now).toISOString(),
                before: new Date(now - REMIND_EVERY).toISOString(),
            },
            type: QueryTypes.SELECT,
        }
    );
    return new Set(rows.map((row) => row.id));
};

const remindRound = async (user, tournamentId, now = Date.now()) => {
    const tournament = await ScoreboardTournament.findByPk(tournamentId);
    if (!tournament) throw notFound('Tournament');
    if (!canManage(user, tournament)) {
        throw new HttpError(403, 'Only the organiser can send reminders');
    }
    if (tournament.status !== 'live' || !tournament.currentRound) {
        throw new HttpError(409, 'Reminders are only for live tournaments');
    }
    let tables = 0;
    const sent = await notifyTournament(tournament.id, async (fresh, entries) => {
        const waiting = (await roundTables(fresh))
            .map((table) => ({ id: table.id, messages: reminderMessages(fresh, entries, table) }))
            .filter((table) => table.messages.length);
        const claimed = await claimReminders(
            waiting.map((table) => table.id),
            now
        );
        const due = waiting.filter((table) => claimed.has(table.id));
        tables = due.length;
        return due.flatMap((table) => table.messages);
    });
    return { enabled: enabled(), tables, sent };
};

let clockTimer = null;
const startClock = () => {
    if (clockTimer || !enabled()) return;
    clockTimer = setInterval(() => checkClocks(), 30_000);
    clockTimer.unref?.();
};

module.exports = {
    pushConfig,
    subscribe,
    unsubscribe,
    notifyTournament,
    remindRound,
    roundTables,
    checkClocks,
    startClock,
};
