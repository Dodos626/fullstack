const express = require('express');

const { register, login, refresh, logout, resetPassword } = require('./auth.controller');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.post('/reset-password', resetPassword);

module.exports = router;
