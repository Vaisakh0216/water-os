# Running Water OS on a server

Everything runs on one Linux server with Docker, for example a Hostinger VPS.
`docker-compose.yml` here starts:

| Service    | What it is                                                         |
|------------|--------------------------------------------------------------------|
| `postgres` | The database (data kept in the `pgdata` volume)                    |
| `migrate`  | Applies database migrations, then stops                            |
| `api`      | The API (uploaded photos kept in the `uploads` volume)             |
| `admin`    | The admin web app                                                  |
| `web`      | Caddy: HTTPS for every site, plus the driver and customer apps     |

The sites are:

- `https://admin.<domain>`: admin
- `https://driver.<domain>`: driver app
- `https://app.<domain>`: customer app
- `https://api.<domain>`: API

Caddy gets free HTTPS certificates from Let's Encrypt by itself once the DNS points at the server.

## What you need

- A VPS with at least 4 GB of RAM. 8 GB is more comfortable, because building the apps takes memory. On Hostinger, KVM 2 works well. Web and Cloud hosting plans can't run Water OS, because they have no Postgres.
- A domain whose DNS you can change.

## First setup

1. **Server.** In Hostinger hPanel, open the VPS and choose the operating system template **Ubuntu 24.04 with Docker**. If the VPS has a firewall, allow ports 22, 80 and 443.

2. **DNS.** In the domain's DNS zone, add four `A` records pointing to the VPS IP address: `admin`, `api`, `driver` and `app`.

3. **Get the code.** The repository is private, so give the server a read-only deploy key. Connect with `ssh root@<vps-ip>` and run:

   ```sh
   ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519
   cat ~/.ssh/id_ed25519.pub
   ```

   On GitHub, open the repo's **Settings → Deploy keys → Add deploy key**, paste the key, and leave write access off. Then run:

   ```sh
   git clone git@github.com:Vaisakh0216/water-os.git /opt/water-os
   cd /opt/water-os
   ```

4. **Settings.** Run:

   ```sh
   cp deploy/.env.example deploy/.env
   nano deploy/.env
   ```

   Set `DOMAIN` and `ACME_EMAIL`. Fill in `DB_PASSWORD`, `APP_DB_PASSWORD` and `JWT_SECRET`, using a separate `openssl rand -hex 32` for each one. Keep this file safe. The database passwords are fixed the first time the database starts.

5. **Start.** Run:

   ```sh
   docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build
   ```

   The first build takes a few minutes. To check that everything is up, run `docker compose -f deploy/docker-compose.yml --env-file deploy/.env ps`.

6. **Demo data (optional).** This adds the fictional companies `saraab` and `nahr`, so the demo has something to show:

   ```sh
   docker compose -f deploy/docker-compose.yml --env-file deploy/.env run --rm -w /app/packages/db migrate node dist/seed.js
   # optional: 90 days of history for the Overview charts
   docker compose -f deploy/docker-compose.yml --env-file deploy/.env run --rm -w /app/packages/db migrate node dist/seed-history.js
   ```

   To sign in, use company `saraab`, `owner@saraab.test` and `WaterOS-demo-2026`. This password is public, so treat everything in these demo companies as public too.

## Demo sign-in codes

No WhatsApp provider is connected yet, so the customer app can't really send sign-in codes. With `DEMO_SHOW_SIGNIN_CODES=on` in `deploy/.env`, the code shows on screen. This only works with the built-in logging sender. Turn it off once real messages go out.

## Updating

To pull the latest code and rebuild, run:

```sh
cd /opt/water-os
git pull
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build
```

Migrations run by themselves before the API starts.

## Logs and backups

- Logs: `docker compose -f deploy/docker-compose.yml --env-file deploy/.env logs -f api`
- Database backup:

  ```sh
  docker compose -f deploy/docker-compose.yml --env-file deploy/.env exec -T postgres pg_dump -U water_os water_os | gzip > water_os-$(date +%F).sql.gz
  ```

  Copy backups off the server. Hostinger VPS snapshots are a good second safety net.
- Uploaded photos live in the Docker volume `water-os_uploads`.
