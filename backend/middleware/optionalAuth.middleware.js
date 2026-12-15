const jwt = require('jsonwebtoken');
const { env } = require('../config/env');

// Attaches req.user when a valid bearer token is present; public requests continue anonymously.
const optionalAuth = (req, _res, next) => {
    const authHeader = req.headers.authorization;

    if (authHeader?.startsWith('Bearer ')) {
        try {
            req.user = jwt.verify(authHeader.slice('Bearer '.length), env.JWT_ACCESS_SECRET, {
                issuer: env.JWT_ISSUER,
                audience: env.JWT_ACCESS_AUDIENCE,
            });
        } catch {
            req.user = undefined;
        }
    }

    return next();
};

const requireRoles =
    (...roles) =>
    (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ success: false, message: 'Authentication required' });
        }

        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Not allowed' });
        }

        return next();
    };

module.exports = { optionalAuth, requireRoles };
