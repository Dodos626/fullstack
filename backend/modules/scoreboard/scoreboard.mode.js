// Casual standings count match wins, never placement or participation bonuses.
const leaderboardPoints = (mode, config = {}) =>
    mode === 'casual'
        ? {
              win: 1,
              draw: 0,
              loss: 0,
              participation: 0,
              ...(config.bestOf ? { bestOf: config.bestOf } : {}),
          }
        : config;

module.exports = { leaderboardPoints };
