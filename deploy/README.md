# Automatic deployment to Hetzner Ubuntu

Every push to `main` (or **Actions → Deploy → Run workflow** on `main`) bootstraps
the host, writes app configuration from GitHub, uploads the exact commit, builds
the production images, runs migrations, and starts Docker Compose.

## GitHub configuration

Under **Settings → Secrets and variables → Actions → Secrets**, set:

| Secret               | Value                                                              |
| -------------------- | ------------------------------------------------------------------ |
| `DEPLOY_HOST`        | Ubuntu server's public IP                                          |
| `DEPLOY_USER`        | SSH username: `deploy`, or an administrative account for bootstrap |
| `DEPLOY_SSH_KEY`     | Entire private SSH key authorized for that user                    |
| `DEPLOY_KNOWN_HOSTS` | Verified `IP ssh-ed25519 PUBLIC_KEY` server host-key entry         |
| `DB_PASSWORD`        | Database password (no fixed format or length)                      |
| `JWT_ACCESS_SECRET`  | Independent secret, at least 16 characters as required by the API  |
| `JWT_REFRESH_SECRET` | Independent secret, at least 16 characters as required by the API  |

Optional secrets for the production bootstrap seeder (`backend/seeders-production`), which
runs on every deployment and creates the club "Λέσχη Φίλων Φανταστικού" and the admin
`dodos626` (Theodoros Chalkidis) if they do not exist yet:

| Secret           | Value                                                                        |
| ---------------- | ---------------------------------------------------------------------------- |
| `ADMIN_PASSWORD` | Password for `dodos626` (8+ characters). Only used when creating the account |
| `ADMIN_EMAIL`    | Optional email for the same account                                          |

Without `ADMIN_PASSWORD` the club is still created and the admin is skipped with a warning.
Changing the secret later does not change an existing password. Once the admin exists the
secret is not needed any more: remove it after the first successful deployment.

Secrets are serialized literally, including punctuation, spaces, quotes, backslashes and `$`
(`deploy/render-env.py` writes double-quoted Compose dotenv values). You can use
`openssl rand -hex 32` to generate secrets, but hexadecimal values are not required.

Add `APP_DOMAIN` as a secret or repository variable, such as `example.com` (no
protocol or path). If both exist, the secret takes precedence.
No manual `.env` creation is needed. The action writes `/opt/fullstack/.env` with
owner-only permissions on every deployment; GitHub is the source of configuration.
Do not commit secrets. Keep the database password stable after the first deployment:
changing the secret does not rotate a password in an existing PostgreSQL database.

## Server prerequisites

SSH must already work using the configured account/key, with a verified host key.
The Hetzner API token `HETZNER_ACCOUNT` cannot authenticate an Ubuntu SSH session
and is not needed by this workflow.

For a fresh **Ubuntu 24.04+** host, the SSH account must be root or have passwordless
sudo. The action installs Ubuntu's `docker.io` and `docker-compose-v2` packages,
starts Docker, grants the account Docker group access, and creates `/opt/fullstack`.
If Docker Engine/Compose are already installed, they are reused.

A `deploy` account without sudo works if it already has Docker access and owns
`/opt/fullstack`. If neither administrative access nor this existing setup is
available, an administrator must grant access once; an SSH key alone cannot grant
the account additional privileges. Docker group membership grants host-level control.

Allow inbound TCP 22, 80, and 443 through Hetzner and Ubuntu firewalls. The action
does not change firewall rules. GitHub-hosted runners must be able to reach SSH.

## Cloudflare DNS and HTTPS

Create DNS-only A records pointing to the server IP for `@`, `user`, `guest`, `admin`,
`gamefinder`, and `scoreboard`. For `APP_DOMAIN=app.example.com`, use `app`, `user.app`,
`guest.app`, `admin.app`, `gamefinder.app`, and `scoreboard.app`. Remove conflicting records; add AAAA only if IPv6
is reachable too.

Caddy obtains certificates automatically once DNS resolves and ports 80/443 are
reachable. Containers can start before DNS is configured, but HTTPS and sign-in
need working DNS. Check `https://YOUR_DOMAIN/api/health` after configuring it.

If enabling Cloudflare proxying later, use **Full (strict)** TLS and configure
Caddy's trusted Cloudflare proxy ranges so auth rate limits see individual clients.

## Operations

PostgreSQL and Caddy state persist in Docker volumes. Only ports 80/443 are
published; the database and API are private. Demo seeders are not run.

Each deployment (`deploy/deploy.sh`), serialized by a lock:

1. builds the images and runs `caddy validate` on the new web image, so a broken
   Caddyfile stops the deployment before the running site is touched;
2. backs up the database with `pg_dump` to `/opt/fullstack/backups/app_db-<UTC date>.dump`
   (custom format; the last 7 are kept);
3. runs migrations, then the production seeder (creates the club and admin only if missing);
4. replaces the containers, then prunes unused images and week-old build cache.

Deployments may briefly interrupt requests. Build, Caddyfile, backup, migration,
and database/API health-check failures fail the workflow; there is no automatic
rollback. To redeploy, use Actions. Reverting a commit and pushing to `main`
redeploys the older app, but does not undo database migrations.

For optional troubleshooting on the server:

```sh
cd /opt/fullstack/current
docker compose --env-file /opt/fullstack/.env -f compose.production.yml ps
docker compose --env-file /opt/fullstack/.env -f compose.production.yml logs --tail=100
```

To restore a backup (stops nothing; replaces the data in `app_db`):

```sh
docker compose --env-file /opt/fullstack/.env -f compose.production.yml exec -T db \
    pg_restore -U app -d app_db --clean --if-exists < /opt/fullstack/backups/app_db-DATE.dump
```

Copy backups off the server too; they live on the same disk as the database. Never run
`down -v` unless you intend to delete app data. Old source releases under
`/opt/fullstack/releases` are retained; remove old ones periodically.
