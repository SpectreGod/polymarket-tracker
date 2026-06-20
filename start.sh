#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo ""
echo "Polymarket Whale Tracker"
echo "━━━━━━━━━━━━━━━━━━━━━━━━"

# ── Backend ────────────────────────────────────────────────────────────────
cd "$SCRIPT_DIR/backend"
[ ! -f .env ] && cp .env.example .env
[ ! -d .venv ] && python3 -m venv .venv
source .venv/bin/activate
pip install -q -r requirements.txt
echo "→ Starting backend on :8001"
python run.py &
BACKEND_PID=$!
sleep 3

# ── Frontend ───────────────────────────────────────────────────────────────
cd "$SCRIPT_DIR/frontend"
[ ! -d node_modules ] && npm install --silent
echo "→ Starting frontend on :3001 (proxies /api/* to backend)"
npm run dev -- --port 3001 &
FRONTEND_PID=$!
sleep 4

# ── ngrok HTTPS tunnel ─────────────────────────────────────────────────────
echo "→ Starting ngrok HTTPS tunnel..."
pkill -f "ngrok http 3001" 2>/dev/null; sleep 1
ngrok http 3001 --log=stdout > /tmp/ngrok-polymarket.log 2>&1 &
NGROK_PID=$!
sleep 4

NGROK_URL=$(curl -s http://localhost:4040/api/tunnels 2>/dev/null | python3 -c "
import sys, json
d = json.load(sys.stdin)
for t in d.get('tunnels', []):
    if t.get('proto') == 'https':
        print(t['public_url'])
        break
" 2>/dev/null || echo "")

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Mac:   http://localhost:3001"
if [ -n "$NGROK_URL" ]; then
  echo "  Phone: $NGROK_URL  ← open this on iPhone"
else
  MY_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)
  echo "  Phone (WiFi only): http://$MY_IP:3001"
  echo "  (ngrok not ready yet — check https://dashboard.ngrok.com)"
fi
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "  Press Ctrl+C to stop."

trap "kill $BACKEND_PID $FRONTEND_PID $NGROK_PID 2>/dev/null" INT TERM
wait
