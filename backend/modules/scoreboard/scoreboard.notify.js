// Notification messages for live tournaments, in English and Greek. Pure functions, so the
// wording and who receives what can be tested without a database or push service.
//
// Only players in a live tournament who haven't dropped get notifications, and only for
// that tournament: a new pairing, five minutes left, time's up (only when their table has no
// result yet) and a result to confirm.

const TEXT = {
    en: {
        paired: (n, table, opponents) =>
            opponents.length
                ? `Round ${n}: table ${table} vs ${opponents.join(', ')}`
                : `Round ${n}: table ${table}`,
        bye: (n) => `Round ${n}: you have a bye`,
        fiveMinutes: (n) => `Round ${n}: 5 minutes left`,
        timeUp: (n) => `Round ${n}: time is up. Report your result.`,
        confirm: (name) => `${name} reported your result. Please confirm it.`,
        reminder: (n) => `Round ${n}: please report your result.`,
    },
    el: {
        paired: (n, table, opponents) =>
            opponents.length
                ? `Γύρος ${n}: τραπέζι ${table} με ${opponents.join(', ')}`
                : `Γύρος ${n}: τραπέζι ${table}`,
        bye: (n) => `Γύρος ${n}: έχεις bye`,
        fiveMinutes: (n) => `Γύρος ${n}: απομένουν 5 λεπτά`,
        timeUp: (n) => `Γύρος ${n}: ο χρόνος τελείωσε. Δήλωσε το αποτέλεσμα.`,
        confirm: (name) => `Ο/Η ${name} δήλωσε το αποτέλεσμά σας. Επιβεβαίωσέ το.`,
        reminder: (n) => `Γύρος ${n}: δήλωσε το αποτέλεσμά σου.`,
    },
};

const textFor = (language) => TEXT[language] || TEXT.en;

const firstName = (player) => player?.firstName || player?.displayName || '?';

// Players who may be notified: entered, not dropped, in a live tournament.
const activeIds = (tournament, entries) =>
    tournament.status === 'live'
        ? new Set(entries.filter((entry) => !entry.dropped).map((entry) => entry.playerId))
        : new Set();

// A new round was paired: one message per seated player, plus byes.
// tables: [{ id, tableNumber, participants: [{ playerId, player }] }]
const pairedMessages = (tournament, entries, round, tables, byes = []) => {
    const active = activeIds(tournament, entries);
    const messages = [];
    for (const table of tables) {
        for (const seat of table.participants) {
            if (!active.has(seat.playerId)) continue;
            const opponents = table.participants
                .filter((other) => other.playerId !== seat.playerId)
                .map((other) => firstName(other.player));
            messages.push({
                playerId: seat.playerId,
                kind: 'paired',
                text: (t) => t.paired(round, table.tableNumber, opponents),
                tag: `round-${tournament.id}-${round}`,
            });
        }
    }
    for (const playerId of byes) {
        if (!active.has(playerId)) continue;
        messages.push({
            playerId,
            kind: 'bye',
            text: (t) => t.bye(round),
            tag: `round-${tournament.id}-${round}`,
        });
    }
    return messages;
};

// Round clock messages. 'fiveMinutes' goes to everyone still playing; 'timeUp' only to
// players whose table has no result (completed or reported).
const clockMessages = (tournament, entries, kind, tables) => {
    const active = activeIds(tournament, entries);
    const round = tournament.currentRound;
    const open = tables.filter((table) => table.status !== 'completed');
    const waiting = kind === 'timeUp' ? open.filter((table) => !table.meta?.report) : open;
    return waiting.flatMap((table) =>
        table.participants
            .filter((seat) => active.has(seat.playerId))
            .map((seat) => ({
                playerId: seat.playerId,
                kind,
                text: (t) => t[kind](round),
                tag: `clock-${tournament.id}-${round}`,
            }))
    );
};

// Organiser's reminder for one unreported table.
const reminderMessages = (tournament, entries, table) => {
    const active = activeIds(tournament, entries);
    if (table.status === 'completed' || table.meta?.report) return [];
    return table.participants
        .filter((seat) => active.has(seat.playerId))
        .map((seat) => ({
            playerId: seat.playerId,
            kind: 'reminder',
            text: (t) => t.reminder(tournament.currentRound),
            tag: `table-${table.id}`,
        }));
};

// A player reported the result: the others at the table are asked to confirm.
const confirmMessages = (tournament, entries, table, reporterId) => {
    const active = activeIds(tournament, entries);
    const reporter = table.participants.find((seat) => seat.playerId === reporterId);
    return table.participants
        .filter((seat) => seat.playerId !== reporterId && active.has(seat.playerId))
        .map((seat) => ({
            playerId: seat.playerId,
            kind: 'confirm',
            text: (t) => t.confirm(firstName(reporter?.player)),
            tag: `table-${table.id}`,
        }));
};

// Which clock message is due now, if any. `sent` remembers what this round already got.
// Five minutes left: between 5:00 and 0:01 remaining. Time's up: at 0:00 or later, but not
// more than ten minutes late (a server restart shouldn't send stale messages).
const dueClock = ({ roundEndsAt, now = Date.now(), sent = {} }) => {
    if (!roundEndsAt) return null;
    const left = new Date(roundEndsAt).getTime() - now;
    if (left <= 0 && left > -10 * 60_000 && !sent.timeUp) return 'timeUp';
    if (left > 0 && left <= 5 * 60_000 && !sent.fiveMinutes && !sent.timeUp) return 'fiveMinutes';
    return null;
};

module.exports = {
    textFor,
    pairedMessages,
    clockMessages,
    reminderMessages,
    confirmMessages,
    dueClock,
};
