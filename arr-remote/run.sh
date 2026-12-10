#!/usr/bin/env bash
# arr-remote launcher — makes first-run setup and daily use one command.
#
#   ./run.sh
#
# On first run it creates config.json for you and tells you what to paste in.
# After that, it starts the app and prints the exact address to open on your
# phone (it reads your Tailscale IP automatically if Tailscale is installed).
set -euo pipefail
cd "$(dirname "$0")"

# 1. Need Python 3.
if ! command -v python3 >/dev/null 2>&1; then
  echo "❌ Python 3 isn't installed. Install it from https://www.python.org/downloads/ and run this again."
  exit 1
fi

# 2. First run? Create the config and stop so the user can fill it in.
if [ ! -f config.json ]; then
  cp config.example.json config.json
  cat <<'MSG'
✅ Created config.json.

Now open config.json in any text editor and paste in your API keys:
  • Radarr key:  Radarr → Settings → General → Security → API Key
  • Sonarr key:  Sonarr → Settings → General → Security → API Key
  (If you only use one of them, delete the other block or leave its key blank.)

Then run ./run.sh again to start the app.
MSG
  exit 0
fi

# 3. Figure out the port (default 8585) from config.json or env.
PORT="$(python3 - <<'PY'
import json, os
try:
    cfg = json.load(open("config.json"))
except Exception:
    cfg = {}
print(os.environ.get("ARR_REMOTE_PORT", cfg.get("port", 8585)))
PY
)"

# 4. Try to show the Tailscale address so the user knows what to open.
echo "----------------------------------------------------------------"
if command -v tailscale >/dev/null 2>&1; then
  TS_IP="$(tailscale ip -4 2>/dev/null | head -1 || true)"
  if [ -n "${TS_IP:-}" ]; then
    echo "📱 On your phone (same Tailscale network), open:"
    echo "      http://${TS_IP}:${PORT}"
  fi
else
  echo "📱 On your phone, open http://<this-machine's-Tailscale-IP>:${PORT}"
  echo "   (run 'tailscale ip -4' to find that IP)"
fi
echo "   Press Ctrl+C here to stop the app."
echo "----------------------------------------------------------------"

# 5. Go.
exec python3 app.py
