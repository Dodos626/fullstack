'use strict';

const bcrypt = require('bcrypt');

// Production bootstrap data. Runs on every deployment and is idempotent:
// existing rows are left untouched, so later edits made in the app are kept.
// Run with: npm run db:seed:prod
const PLACE = {
    slug: 'lesxi-filon-fantastikou',
    name: 'Λέσχη Φίλων Φανταστικού',
};

const ADMIN = {
    username: 'dodos626',
    firstName: 'Theodoros',
    lastName: 'Chalkidis',
};

module.exports = {
    async up(queryInterface) {
        const sequelize = queryInterface.sequelize;
        const select = (sql, replacements, transaction) =>
            sequelize.query(sql, { replacements, transaction, type: sequelize.QueryTypes.SELECT });

        await sequelize.transaction(async (transaction) => {
            let [user] = await select(
                'SELECT id, role FROM "Users" WHERE username = :username',
                { username: ADMIN.username },
                transaction
            );

            if (!user) {
                const password = process.env.ADMIN_PASSWORD;

                if (!password || password.length < 8) {
                    console.warn(
                        `[seed] Skipping admin "${ADMIN.username}": set ADMIN_PASSWORD (8+ characters) to create it.`
                    );
                } else {
                    [user] = await select(
                        `INSERT INTO "Users" (email, username, "passwordHash", role, "createdAt", "updatedAt")
                         VALUES (:email, :username, :hash, 'admin', NOW(), NOW())
                         RETURNING id, role`,
                        {
                            email: process.env.ADMIN_EMAIL?.trim().toLowerCase() || null,
                            username: ADMIN.username,
                            hash: await bcrypt.hash(password, 10),
                        },
                        transaction
                    );
                    console.log(`[seed] Created admin "${ADMIN.username}".`);
                }
            } else if (user.role !== 'admin') {
                await sequelize.query(
                    'UPDATE "Users" SET role = \'admin\', "updatedAt" = NOW() WHERE id = :id',
                    { replacements: { id: user.id }, transaction }
                );
                console.log(`[seed] Promoted "${ADMIN.username}" to admin.`);
            }

            const [existingPlace] = await select(
                'SELECT id FROM "ScoreboardPlaces" WHERE slug = :slug',
                { slug: PLACE.slug },
                transaction
            );

            if (!existingPlace) {
                await select(
                    `INSERT INTO "ScoreboardPlaces" (slug, name, active, "createdById", "createdAt", "updatedAt")
                     VALUES (:slug, :name, true, :createdById, NOW(), NOW())
                     RETURNING id`,
                    { ...PLACE, createdById: user?.id ?? null },
                    transaction
                );
                console.log(`[seed] Created place "${PLACE.name}".`);
            }

            let [player] = await select(
                'SELECT id, "userId" FROM "ScoreboardPlayers" WHERE username = :username',
                { username: ADMIN.username },
                transaction
            );

            if (!player) {
                [player] = await select(
                    `INSERT INTO "ScoreboardPlayers"
                         (username, "firstName", "lastName", "userId", "createdById", "createdAt", "updatedAt")
                     VALUES (:username, :firstName, :lastName, :userId, :userId, NOW(), NOW())
                     RETURNING id, "userId"`,
                    { ...ADMIN, userId: user?.id ?? null },
                    transaction
                );
                console.log(`[seed] Created player "${ADMIN.username}".`);
            } else if (!player.userId && user) {
                await sequelize.query(
                    'UPDATE "ScoreboardPlayers" SET "userId" = :userId, "updatedAt" = NOW() WHERE id = :id',
                    { replacements: { userId: user.id, id: player.id }, transaction }
                );
            }
        });
    },

    // Bootstrap data is not removed automatically; delete it from the app if needed.
    async down() {},
};
