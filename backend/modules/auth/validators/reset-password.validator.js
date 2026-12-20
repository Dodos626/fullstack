const { z } = require('zod');

const resetPasswordSchema = z.object({
    code: z.string().min(20).max(128),
    newPassword: z.string().min(8).max(128),
});

module.exports = { resetPasswordSchema };
