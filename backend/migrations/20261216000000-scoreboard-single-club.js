'use strict';

// The scoreboard now serves one club (Λέσχη Φίλων Φανταστικού). Leaderboards from any
// other place move into it (slugs made unique), and the other places are removed.
// Every player now belongs to the club, so the place/player link table is dropped.
// The ScoreboardPlaces table stays so multiple clubs can return later.
const CLUB = { slug: 'lesxi-filon-fantastikou', name: 'Λέσχη Φίλων Φανταστικού' };

module.exports = {
    async up(queryInterface) {
        const sequelize = queryInterface.sequelize;

        await sequelize.transaction(async (transaction) => {
            const select = (sql, replacements = {}) =>
                sequelize.query(sql, {
                    replacements,
                    transaction,
                    type: sequelize.QueryTypes.SELECT,
                });

            const [club] = await select(
                `INSERT INTO "ScoreboardPlaces" (slug, name, active, "createdAt", "updatedAt")
                 VALUES (:slug, :name, true, NOW(), NOW())
                 ON CONFLICT (slug) DO UPDATE SET active = true
                 RETURNING id`,
                CLUB
            );

            const others = await select('SELECT id, slug FROM "ScoreboardPlaces" WHERE id <> :id', {
                id: club.id,
            });

            for (const place of others) {
                const leaderboards = await select(
                    'SELECT id, slug FROM "ScoreboardLeaderboards" WHERE "placeId" = :placeId',
                    { placeId: place.id }
                );

                for (const leaderboard of leaderboards) {
                    let slug = leaderboard.slug;
                    for (let suffix = 2; ; suffix += 1) {
                        const [taken] = await select(
                            'SELECT 1 FROM "ScoreboardLeaderboards" WHERE "placeId" = :clubId AND slug = :slug',
                            { clubId: club.id, slug }
                        );
                        if (!taken) {
                            break;
                        }
                        slug = `${leaderboard.slug}-${place.slug}`.slice(0, 76);
                        if (suffix > 2) {
                            slug = `${slug}-${suffix}`;
                        }
                    }

                    await sequelize.query(
                        'UPDATE "ScoreboardLeaderboards" SET "placeId" = :clubId, slug = :slug WHERE id = :id',
                        { replacements: { clubId: club.id, slug, id: leaderboard.id }, transaction }
                    );
                }

                await sequelize.query(
                    `UPDATE "ScoreboardAuditLogs" SET "placeId" = :clubId WHERE "placeId" = :placeId`,
                    { replacements: { clubId: club.id, placeId: place.id }, transaction }
                );
                await sequelize.query('DELETE FROM "ScoreboardPlaces" WHERE id = :id', {
                    replacements: { id: place.id },
                    transaction,
                });
            }

            await queryInterface.dropTable('ScoreboardPlacePlayers', { transaction });
        });
    },

    // Merged places cannot be split back apart; only the link table is recreated.
    async down(queryInterface, Sequelize) {
        await queryInterface.createTable('ScoreboardPlacePlayers', {
            placeId: {
                type: Sequelize.INTEGER,
                allowNull: false,
                primaryKey: true,
                references: { model: 'ScoreboardPlaces', key: 'id' },
                onDelete: 'CASCADE',
            },
            playerId: {
                type: Sequelize.INTEGER,
                allowNull: false,
                primaryKey: true,
                references: { model: 'ScoreboardPlayers', key: 'id' },
                onDelete: 'CASCADE',
            },
            createdAt: { type: Sequelize.DATE, allowNull: false },
            updatedAt: { type: Sequelize.DATE, allowNull: false },
        });
    },
};
