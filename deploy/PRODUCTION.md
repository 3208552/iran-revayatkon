# Production Deployment Notes

## Current implementation status

- API build passes.
- Dashboard build passes.
- API unit tests pass.
- API e2e tests pass.
- Bot smoke test passes locally.
- Bale webhook support is available at `POST /api/bot/webhook/:secret`.
- Future public website ingestion is prepared at `POST /api/public/submissions`.
- Public bootstrap data for a future site is available at `GET /api/public/bootstrap`.
- The frontend now serves both:
  - the public site at `/`
  - the admin dashboard at `/admin`

## Release bundle workflow

1. Build the project locally:

```bash
npm run build
```

2. Create a server bundle:

```bash
npm run release:bundle
```

3. Optional offline bundle with local `node_modules` included:

```bash
npm run release:bundle:offline
```

Generated files:

- `release/server-bundle.tgz`
- `release/revayatbot-dist.zip`
- `release/bundle-manifest.txt`

## Server setup workflow

Upload `release/server-bundle.tgz` to the Ubuntu server, then run:

```bash
chmod +x deploy/server-setup.sh
BOT_TOKEN="your-bale-token" \
APP_BUNDLE="/path/to/server-bundle.tgz" \
DB_PASSWORD="strong-db-password" \
JWT_SECRET="strong-jwt-secret" \
SUPERADMIN_LOGIN="superadmin" \
SUPERADMIN_PASSWORD="ChangeMe123!" \
./deploy/server-setup.sh
```

The script can:

- install Nginx, PostgreSQL, FFmpeg, Node.js, and PM2
- extract the release bundle into `/opt/revayatbot`
- install runtime dependencies for `apps/api`
- create the database and database user
- write the production `.env`
- publish the dashboard to `/var/www/revayatbot/dashboard`
- start the API with PM2
- verify `http://127.0.0.1:3000/api/health`

## Windows local deploy workflow

When direct SSH from this working session is blocked but the Windows machine itself can reach the server, use the local deploy runner:

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy\local-deploy.ps1 `
  -ServerHost "your-server-host" `
  -User "ubuntu" `
  -Password "your-server-password" `
  -BotToken "your-bale-token" `
  -DbPassword "strong-db-password" `
  -JwtSecret "strong-jwt-secret"
```

It will:

- build the project
- create the release bundle
- upload the bundle with `pscp`
- upload `server-setup.sh`
- run the remote install through `plink`
- remove legacy PM2 names from `OLD_PM2_NAMES`
- optionally stop legacy systemd services from `OLD_SYSTEMD_SERVICES`
- run a final health check over SSH

For a direct server deployment, keep `BALE_HTTP_PROXY` empty. The bot talks to `https://tapi.bale.ai` directly unless an outbound proxy is explicitly configured.

Useful local deploy flags:

- `-ProbeOnly`
- `-SkipBuild`
- `-IncludeNodeModules`
- `-BotMode polling`
- `-BotMode webhook -PublicBaseUrl https://your-iran-domain`
- `-OldPm2Names "dasgar,revayatbot-api"`
- `-OldSystemdServices "dasgar"`
- `-InstallWhisper:$true`

Important:

- The default local deploy no longer uses `sslip.io` or any foreign hostname helper.
- If only a raw IP is available, deployment defaults to `http://<server-ip>`.
- A true Bale `web_app` launcher still requires a final `HTTPS` public URL. Prefer a domestic domain/certificate that stays reachable from inside Iran.
- If `HTTPS` is not ready yet, the bot falls back to a single URL button instead of a raw text link.

## Managed VPN fallback with WireGuard

When Hotspot Shield interferes with SSH or deployment, a self-managed tunnel can be used instead.

Server-side helper:

```bash
chmod +x deploy/setup-wireguard-server.sh
WG_SERVER_PUBLIC_IP=65.109.210.185 \
WG_CLIENT_PUBLIC_KEY="<client-public-key>" \
./deploy/setup-wireguard-server.sh
```

Windows client helper:

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy\install-wireguard-tunnel.ps1 `
  -TunnelName "revayat-managed-split" `
  -ServerPublicKey "<server-public-key>" `
  -PresharedKey "<preshared-key>" `
  -Endpoint "65.109.210.185:51820" `
  -AllowedIPs "10.66.66.1/32"
```

This creates a manageable split-tunnel profile first, so the existing internet route is not hijacked and the working session stays stable.

## VPN bypass for one server IP

If a VPN captures the default route and breaks access to only the VPS, add a host-specific bypass route on Windows:

```powershell
Start-Process powershell -Verb RunAs -ArgumentList '-ExecutionPolicy Bypass -File ".\deploy\fix-server-route.ps1" -ServerHost "your-server-host"'
```

That script does not disable the VPN globally. It only pins the single server IP through the current non-VPN default gateway.

To remove it later:

```powershell
Start-Process powershell -Verb RunAs -ArgumentList '-ExecutionPolicy Bypass -File ".\deploy\fix-server-route.ps1" -ServerHost "your-server-host" -Remove'
```

Expected frontend routes after deployment:

- `/`
- `/archive`
- `/submit`
- `/admin/login`
- `/admin`

Useful flags:

- `BOT_MODE=polling`
- `BOT_MODE=webhook`
- `PUBLIC_BASE_URL=https://your-domain`
- `INSTALL_SYSTEM_PACKAGES=false`
- `INSTALL_NODEJS=false`
- `RUN_NPM_INSTALL=false`

## Polling vs webhook

Use polling when:

- only a raw IP is available
- SSL is not ready yet
- you want the simplest first deployment

Use webhook when:

- a domain is attached
- SSL is active
- `PUBLIC_BASE_URL` is stable and reachable over HTTPS

Webhook URL pattern:

```text
https://your-domain/api/bot/webhook/<BOT_WEBHOOK_SECRET>
```

## Voice-to-text note

I could not confirm an officially supported Bale Bot API speech-to-text endpoint for bot-side automation from the docs available during implementation. Because of that, the production-safe fallback remains:

- local CLI transcription via `LOCAL_TRANSCRIPTION_COMMAND`
- or OpenAI Whisper if `OPENAI_API_KEY` is configured

For Persian production deployment, the preferred practical fallback is `whisper.cpp` on the server.

Install it with:

```bash
chmod +x deploy/install-whisper.sh
./deploy/install-whisper.sh
```

Suggested local fallback:

```bash
LOCAL_TRANSCRIPTION_COMMAND=ffmpeg -y -i {input} -ar 16000 -ac 1 {output_dir}/{input_base}.wav && /opt/whisper.cpp/build/bin/whisper-cli -m /opt/whisper.cpp/models/ggml-base.bin -f {output_dir}/{input_base}.wav -l {language} -otxt -of {output_dir}/{input_base}
LOCAL_TRANSCRIPTION_TIMEOUT_MS=600000
```

Available placeholders inside `LOCAL_TRANSCRIPTION_COMMAND`:

- `{input}` quoted absolute input file path
- `{output}` quoted default transcription output file path
- `{output_dir}` raw output directory path
- `{output_dir_q}` quoted output directory path
- `{input_dir}` raw input directory path
- `{input_dir_q}` quoted input directory path
- `{input_base}` raw input filename without extension
- `{input_base_q}` quoted input filename without extension
- `{language}` language code
- `{language_q}` quoted language code

## Planned super admin credentials

- Login: `superadmin`
- Password: `ChangeMe123!`

Change them after the first successful live deployment.

## Current blocker

If the current target server accepts TCP on `22` but does not present an SSH banner, or `80/443` accept connections without returning an HTTP response, the VPS itself still needs recovery before deployment can proceed.

If the VPS accepts TCP but SSH/HTTP still do not answer correctly, use the provider web console and run:

```bash
chmod +x deploy/server-recovery.sh
./deploy/server-recovery.sh
```

That recovery script:

- reopens ports `22`, `80`, `443`
- restarts `ssh` / `sshd`
- restarts `nginx` if installed
- prints interface, listener, and firewall state for diagnosis
