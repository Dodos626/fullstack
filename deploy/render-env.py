"""Serialize GitHub secrets as literal Docker Compose dotenv values."""

import os


def quote(value):
    # Compose dotenv: single quotes can't hold a trailing backslash or a quote, so use double
    # quotes and escape what Compose interprets there (backslash, quote, $ and newlines).
    escaped = (
        value.replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("$", "\\$")
        .replace("\n", "\\n")
        .replace("\r", "\\r")
    )
    return f'"{escaped}"'


for name in ("APP_DOMAIN", "DB_PASSWORD", "JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"):
    print(f"{name}={quote(os.environ[name])}")

# Optional: only needed until the production admin account exists.
for name in ("ADMIN_PASSWORD", "ADMIN_EMAIL"):
    if os.environ.get(name):
        print(f"{name}={quote(os.environ[name])}")

# Optional: phone notifications for the scoreboard (Web Push). Without them notifications
# stay switched off.
for name in ("VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"):
    if os.environ.get(name):
        print(f"{name}={quote(os.environ[name])}")
