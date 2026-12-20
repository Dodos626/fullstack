const { z } = require('zod');
const { SHAPES } = require('./games');
const { METRICS } = require('./scoreboard.challenges');

const id = z.coerce.number().int().positive();
const optionalText = (max) =>
    z
        .string()
        .trim()
        .max(max)
        .transform((value) => value || null)
        .nullable()
        .optional();
const slug = z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and dashes')
    .max(80);
const username = z
    .string()
    .trim()
    .toLowerCase()
    .regex(
        /^[\p{L}\p{N}._-]{2,40}$/u,
        'Usernames use 2-40 letters, numbers, dots, dashes or underscores'
    );
const tag = z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(40)
    .regex(/^[\p{L}\p{N} _-]+$/u, 'Tags use letters, numbers, spaces and dashes');
const points = z.coerce.number().int().min(-100).max(100);

const pointsConfigSchema = z.object({
    win: points,
    draw: points,
    loss: points,
    participation: points.default(0),
    placement: z.array(points).max(12).optional(),
    // Best of 1, 3 or 5 for 1v1 matches (Magic).
    bestOf: z.coerce
        .number()
        .int()
        .refine((value) => [1, 3, 5].includes(value))
        .optional(),
});

const clubUpdateSchema = z
    .object({
        name: z.string().trim().min(2).max(120),
        description: optionalText(2000),
        location: optionalText(200),
    })
    .partial();

const playerCreateSchema = z.object({
    username,
    firstName: z.string().trim().min(1).max(60),
    lastName: z.string().trim().max(60).default(''),
});

const playerUpdateSchema = playerCreateSchema.partial();

const leaderboardCreateSchema = z.object({
    mode: z.enum(['competitive', 'casual']).default('competitive'),
    name: z.string().trim().min(2).max(120),
    slug: slug.optional(),
    description: optionalText(2000),
    gameType: z.string().trim().min(1).max(40),
    format: z.string().trim().min(1).max(40),
    defaultShape: z.enum(SHAPES).optional(),
    tags: z.array(tag).max(20).default([]),
    pointsConfig: pointsConfigSchema.optional(),
});

// The game and format are locked once a leaderboard exists.
const leaderboardUpdateSchema = leaderboardCreateSchema
    .omit({ gameType: true, format: true })
    .partial()
    .extend({ active: z.boolean().optional(), mode: z.enum(['competitive', 'casual']).optional() });

const participantSchema = z.object({
    playerId: id,
    team: z.coerce.number().int().min(1).max(16).nullable().optional(),
    placement: z.coerce.number().int().min(1).max(16).nullable().optional(),
    result: z.enum(['win', 'loss', 'draw']).nullable().optional(),
    score: z.coerce.number().int().min(-100000).max(100000).nullable().optional(),
    meta: z.record(z.string(), z.unknown()).default({}),
});

const gameCreateSchema = z.object({
    leaderboardId: id,
    tournamentId: id.nullable().optional(),
    round: z.coerce.number().int().min(1).max(99).nullable().optional(),
    tableNumber: z.coerce.number().int().min(1).max(999).nullable().optional(),
    shape: z.enum(SHAPES),
    status: z.enum(['pending', 'completed']).default('completed'),
    outcome: z.enum(['win', 'loss']).optional(),
    playedAt: z.coerce.date().optional(),
    notes: optionalText(2000),
    meta: z.record(z.string(), z.unknown()).default({}),
    participants: z.array(participantSchema).min(1).max(16),
});

const gameUpdateSchema = gameCreateSchema.omit({ leaderboardId: true, tournamentId: true });

// A player's report of their tournament table: the result only.
const gameReportSchema = gameCreateSchema.pick({
    shape: true,
    outcome: true,
    meta: true,
    participants: true,
});

const reportDisputeSchema = z.object({ note: optionalText(300) });

// Elimination options: seeding, 3rd place match (single), bracket reset (double).
const elimSchema = z.object({
    seeding: z.enum(['random', 'leaderboard']).optional(),
    thirdPlace: z.boolean().optional(),
    reset: z.boolean().optional(),
});

// Self sign-up: open or closed, with an optional deadline.
const signupSchema = z.object({
    open: z.boolean(),
    closesAt: z.coerce.date().nullable().optional(),
});

// Prizes per finishing place, e.g. [{ place: 1, prize: 'Booster box' }]. One per place.
const prizesSchema = z
    .array(
        z.object({
            place: z.coerce.number().int().min(1).max(64),
            prize: z.string().trim().min(1).max(80),
        })
    )
    .max(16)
    .refine((list) => new Set(list.map((entry) => entry.place)).size === list.length, {
        message: 'Each place can only have one prize',
    });

const tournamentCreateSchema = z.object({
    leaderboardId: id,
    name: z.string().trim().min(2).max(120),
    kind: z.string().trim().min(1).max(40),
    startsAt: z.coerce.date().optional(),
    notes: optionalText(2000),
    playerIds: z.array(id).max(256).default([]),
    structure: z
        .enum(['swiss', 'draft', 'pods', 'tables', 'roundrobin', 'elimination', 'double', 'manual'])
        .optional(),
    elim: elimSchema.optional(),
    scoring: z.enum(['mtr', 'fab', 'cedh', 'placement', 'vp']).optional(),
    shape: z.enum(['ffa', 'teams']).optional(),
    bestOf: z.coerce
        .number()
        .int()
        .refine((value) => [1, 3, 5].includes(value))
        .optional(),
    rounds: z.coerce.number().int().min(1).max(15).nullable().optional(),
    cut: z.coerce
        .number()
        .int()
        .refine((value) => [0, 2, 3, 4, 5, 6, 8, 10, 16].includes(value))
        .nullable()
        .optional(),
    roundMinutes: z.coerce.number().int().min(0).max(600).nullable().optional(),
    signup: signupSchema.optional(),
    prizes: prizesSchema.optional(),
});

const tournamentUpdateSchema = z.object({
    name: z.string().trim().min(2).max(120).optional(),
    startsAt: z.coerce.date().optional(),
    signup: signupSchema.optional(),
    kind: z.string().trim().min(1).max(40).optional(),
    notes: optionalText(2000),
    status: z.enum(['draft', 'live', 'finished']).optional(),
    currentRound: z.coerce.number().int().min(0).max(99).optional(),
    roundMinutes: z.coerce.number().int().min(0).max(600).optional(),
    structure: z
        .enum(['swiss', 'draft', 'pods', 'tables', 'roundrobin', 'elimination', 'double', 'manual'])
        .optional(),
    elim: elimSchema.optional(),
    scoring: z.enum(['mtr', 'fab', 'cedh', 'placement', 'vp']).optional(),
    bestOf: z.coerce
        .number()
        .int()
        .refine((value) => [1, 3, 5].includes(value))
        .optional(),
    rounds: z.coerce.number().int().min(1).max(15).nullable().optional(),
    cut: z.coerce
        .number()
        .int()
        .refine((value) => [0, 2, 3, 4, 5, 6, 8, 10, 16].includes(value))
        .nullable()
        .optional(),
    defaultRoundMinutes: z.coerce.number().int().min(0).max(600).nullable().optional(),
    prizes: prizesSchema.optional(),
});

const tournamentEntriesSchema = z.object({
    add: z.array(id).max(256).default([]),
    remove: z.array(id).max(256).default([]),
    drop: z.array(id).max(256).default([]),
    undrop: z.array(id).max(256).default([]),
    // Players added after round 1: how the rounds they missed count.
    lateResult: z.enum(['bye', 'loss']).optional(),
});

// A browser's push subscription (PushSubscription.toJSON()).
const pushEndpointSchema = z.object({
    endpoint: z.string().url().startsWith('https://').max(2000),
});
const pushSubscriptionSchema = pushEndpointSchema.extend({
    keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
    language: z.enum(['en', 'el']).default('en'),
});

const accountSchema = z.object({
    password: z.string().min(8).max(128).optional(),
    role: z.enum(['scoreboard', 'scoreboard_admin']).optional(),
    email: z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email())
        .nullable()
        .optional()
        .or(z.literal('').transform(() => null)),
});

const passwordChangeSchema = z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128),
});

const standingsQuerySchema = z.object({
    leaderboards: z
        .string()
        .optional()
        .transform((value) =>
            value
                ? value
                      .split(',')
                      .map(Number)
                      .filter((entry) => Number.isInteger(entry) && entry > 0)
                : []
        ),
    tag: tag.optional(),
    filterKey: z.string().trim().max(40).optional(),
    filterValue: z.string().trim().max(200).optional(),
});

const pageQuerySchema = z.object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    filterKey: z.string().trim().max(40).optional(),
    filterValue: z.string().trim().max(200).optional(),
});

const cardSearchSchema = z.object({
    q: z.string().trim().max(80).default(''),
    format: z.string().trim().max(40).optional(),
});

const challengeSchema = z.object({
    title: z.string().trim().min(2).max(120),
    description: optionalText(2000),
    metric: z.enum(METRICS),
    target: z.coerce.number().int().min(1).max(1000),
    gameType: z.string().trim().min(1).max(40).nullable().optional(),
    leaderboardId: id.nullable().optional(),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
});

const challengeUpdateSchema = challengeSchema.partial();

const challengeQuerySchema = z.object({
    all: z
        .enum(['true', 'false'])
        .optional()
        .transform((value) => value === 'true'),
    playerId: id.optional(),
});

const rivalryQuerySchema = z.object({
    leaderboardId: id.optional(),
    gameType: z.string().trim().max(40).optional(),
    filterKey: z.string().trim().max(40).optional(),
    filterValue: z.string().trim().max(200).optional(),
});

module.exports = {
    challengeSchema,
    challengeUpdateSchema,
    challengeQuerySchema,
    rivalryQuerySchema,
    clubUpdateSchema,
    cardSearchSchema,
    playerCreateSchema,
    playerUpdateSchema,
    leaderboardCreateSchema,
    leaderboardUpdateSchema,
    gameCreateSchema,
    gameUpdateSchema,
    gameReportSchema,
    reportDisputeSchema,
    tournamentCreateSchema,
    tournamentUpdateSchema,
    tournamentEntriesSchema,
    pushEndpointSchema,
    pushSubscriptionSchema,
    accountSchema,
    passwordChangeSchema,
    standingsQuerySchema,
    pageQuerySchema,
    pointsConfigSchema,
};
