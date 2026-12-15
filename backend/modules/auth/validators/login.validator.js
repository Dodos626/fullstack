const { z } = require('zod');

const loginSchema = z
    .object({
        email: z.string().trim().toLowerCase().max(254).optional(),
        identifier: z.string().trim().toLowerCase().max(254).optional(),
        password: z.string().min(8).max(128),
    })
    .transform(({ email, identifier, password }) => ({
        identifier: identifier || email || '',
        password,
    }))
    .refine(({ identifier }) => identifier.length >= 2, {
        message: 'Enter your username or email',
        path: ['identifier'],
    });

module.exports = {
    loginSchema,
};
