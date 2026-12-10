# arr-remote

Add movies and TV shows to **Radarr** and **Sonarr** from your phone — over
Tailscale, from anywhere. One small Python file, no dependencies, no cloud.

![how it works](https://img.shields.io/badge/deps-none-brightgreen) ![python](https://img.shields.io/badge/python-3.8%2B-blue)

```
  phone (Tailscale)  ──►  arr-remote  ──►  Radarr / Sonarr
   browser / PWA          app.py            (localhost)
```

Your phone talks to `app.py`; `app.py` talks to Radarr/Sonarr. Nothing leaves
your tailnet, and the API keys stay on the home machine.

## What it does

- Search movies (Radarr) or shows (Sonarr) from one mobile-first screen.
- Tap **Add** → pick a quality profile + root folder → it's added **and a
  search is kicked off automatically** so a download starts.
- Titles already in your library show a "✓ In library" badge instead.
- Installable to your phone's home screen (PWA).

## Setup (the easy way)

On the computer that runs Radarr/Sonarr, open a terminal in this folder and run:

```bash
./run.sh
```

The first time, it creates a `config.json` for you and tells you to paste in
your **API keys**. Find each key in the app under **Settings → General →
Security → API Key**. Open `config.json` in any text editor, paste them in,
save, and run `./run.sh` again. (If you only use one of Radarr/Sonarr, delete
the other block or leave its key blank.)

That second run starts the app and prints the exact address to open on your
phone — something like:

```
📱 On your phone, open:
      http://100.101.102.103:8585
```

Open that in your phone's browser (both devices must be on the same Tailscale
network). Then tap *Share → Add to Home Screen* to install it like a real app.

> **No `./run.sh`?** On Windows, or if you prefer: `python3 app.py` does the
> same thing once `config.json` exists (copy it from `config.example.json`).
> To find the address by hand, run `tailscale ip -4`.

> **Prefer env vars over a file?** Set `RADARR_URL`, `RADARR_API_KEY`,
> `SONARR_URL`, `SONARR_API_KEY` instead of creating `config.json`.

## Keep it running (optional)

### systemd (Linux)
A ready-made unit is in [`arr-remote.service`](arr-remote.service). Edit the
paths/user, then:

```bash
sudo cp arr-remote.service /etc/systemd/system/
sudo systemctl enable --now arr-remote
```

### Docker
There's no image to pull — it's stdlib only — but if your *arr stack is in
Docker you can run it with the base `python` image:

```bash
docker run -d --name arr-remote --restart unless-stopped \
  --network host \
  -v "$PWD/arr-remote:/app" -w /app \
  python:3-alpine python3 app.py
```
(`--network host` lets it reach Radarr/Sonarr on localhost. On non-Linux
Docker, use your host's LAN IP in `config.json` instead of `localhost`.)

## Configuration reference

| Key | Env var | Default | Notes |
|-----|---------|---------|-------|
| `radarr.url` | `RADARR_URL` | – | Radarr base URL |
| `radarr.apiKey` | `RADARR_API_KEY` | – | Radarr API key |
| `sonarr.url` | `SONARR_URL` | – | Sonarr base URL |
| `sonarr.apiKey` | `SONARR_API_KEY` | – | Sonarr API key |
| `host` | `ARR_REMOTE_HOST` | `0.0.0.0` | Bind address |
| `port` | `ARR_REMOTE_PORT` | `8585` | Listen port |

## Security notes

- Access is protected by Tailscale — only devices on your tailnet can reach the
  port. Don't forward this port to the public internet.
- Self-signed HTTPS on Radarr/Sonarr is tolerated (cert verification is relaxed
  for those upstream calls only).
- `config.json` holds your API keys and is git-ignored.

## Defaults when adding

- **Movies:** monitored, minimum availability *Released*, search on add.
- **Shows:** monitored, all seasons, season folders on, search on add.

Adjust these in `app.py` (`api_add`) if you want different behavior.
