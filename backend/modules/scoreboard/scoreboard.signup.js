// Self sign-up for draft tournaments. The organiser opens sign-up (optionally until a
// deadline); players whose login is linked to a player profile can then join or leave
// until round 1 is paired. Guests (profiles without a login) are added by organisers.
//
// Stored in tournament.meta.signup: { open: boolean, closesAt: ISO string | null }.

const signupOf = (tournament) => {
    const signup = tournament.meta?.signup || {};
    return { open: Boolean(signup.open), closesAt: signup.closesAt || null };
};

// Why a player can't join or leave right now, or null when they can. `player` is the
// viewer's linked player profile (null for a login without one).
const signupBlock = (tournament, { player, now = new Date() }) => {
    const signup = signupOf(tournament);
    if (tournament.status !== 'draft' || tournament.currentRound > 0) return 'started';
    if (!signup.open) return 'closed';
    if (signup.closesAt && new Date(signup.closesAt) <= now) return 'deadline';
    if (!player) return 'noPlayer';
    return null;
};

// Draft tournaments are public only while sign-up is open; members always see them.
const isPublicDraft = (tournament) => tournament.status === 'draft' && signupOf(tournament).open;

// Who can see a tournament (and its tables): members see everything; everyone else only
// tournaments on active leaderboards that aren't private drafts.
const canSee = (tournament, leaderboard, member) =>
    member ||
    Boolean(leaderboard?.active && (tournament?.status !== 'draft' || isPublicDraft(tournament)));

// iCalendar (RFC 5545) event for "Add to calendar". Events without a known length get
// three hours. Text is escaped and lines folded at 75 octets.
const icsText = (value) =>
    String(value ?? '')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r?\n/g, '\\n');
const icsDate = (date) =>
    new Date(date)
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d{3}/, '');
const fold = (line) => {
    const bytes = Buffer.from(line, 'utf8');
    if (bytes.length <= 75) return line;
    const parts = [];
    let start = 0;
    let limit = 75;
    while (start < bytes.length) {
        let end = Math.min(start + limit, bytes.length);
        // Don't split a multi-byte character (continuation bytes are 10xxxxxx).
        while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end -= 1;
        parts.push(bytes.subarray(start, end).toString('utf8'));
        start = end;
        limit = 74; // continuation lines start with a space
    }
    return parts.join('\r\n ');
};
const tournamentIcs = ({ id, name, startsAt, notes, location, url, now = new Date() }) => {
    const start = new Date(startsAt);
    const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
    return `${[
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Scoreboard//Tournaments//EN',
        'CALSCALE:GREGORIAN',
        'BEGIN:VEVENT',
        `UID:tournament-${id}@scoreboard`,
        `DTSTAMP:${icsDate(now)}`,
        `DTSTART:${icsDate(start)}`,
        `DTEND:${icsDate(end)}`,
        `SUMMARY:${icsText(name)}`,
        ...(notes ? [`DESCRIPTION:${icsText(notes)}`] : []),
        ...(location ? [`LOCATION:${icsText(location)}`] : []),
        ...(url ? [`URL:${url}`] : []),
        'END:VEVENT',
        'END:VCALENDAR',
    ]
        .map(fold)
        .join('\r\n')}\r\n`;
};

module.exports = { signupOf, signupBlock, isPublicDraft, canSee, tournamentIcs };
