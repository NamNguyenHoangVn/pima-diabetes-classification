#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

MODEL_PATH="$SCRIPT_DIR/knn_pima_model.pkl"

if [[ ! -f "$MODEL_PATH" ]]; then
  echo "Model not found. Training the KNN model..."
  python3 main.py
fi

CLOUDFLARED_BIN="$(command -v cloudflared || true)"
if [[ -z "$CLOUDFLARED_BIN" ]]; then
  for candidate in /opt/homebrew/bin/cloudflared /usr/local/bin/cloudflared; do
    if [[ -x "$candidate" ]]; then
      CLOUDFLARED_BIN="$candidate"
      break
    fi
  done
fi

if [[ -z "$CLOUDFLARED_BIN" ]]; then
  echo "cloudflared is not installed."
  echo "Install it with: brew install cloudflared"
  exit 1
fi

if curl --silent --output /dev/null --max-time 1 http://127.0.0.1:8000/; then
  echo "Port 8000 is already serving a response. Stop that service and try again."
  exit 1
fi

UVICORN_PID=""
CLOUDFLARED_PID=""
LOG_FILE="$(mktemp -t cloudflared)"

cleanup() {
  local exit_code=$?
  trap - EXIT INT TERM

  for pid in "$CLOUDFLARED_PID" "$UVICORN_PID"; do
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
    fi
  done

  rm -f "$LOG_FILE"
  exit "$exit_code"
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

echo "Starting FastAPI on port 8000..."
python3 -m uvicorn api:app --host 0.0.0.0 --port 8000 &
UVICORN_PID=$!

SERVER_READY=0
for ((attempt = 1; attempt <= 45; attempt++)); do
  if ! kill -0 "$UVICORN_PID" 2>/dev/null; then
    echo "FastAPI stopped before becoming ready."
    exit 1
  fi
  if curl --silent --fail --max-time 2 http://localhost:8000/eda-metrics >/dev/null; then
    SERVER_READY=1
    break
  fi
  sleep 1
done

if [[ "$SERVER_READY" -ne 1 ]]; then
  echo "FastAPI did not become ready on port 8000 within 45 seconds."
  exit 1
fi

echo "FastAPI is ready. Starting the temporary Cloudflare Tunnel..."
"$CLOUDFLARED_BIN" tunnel --protocol http2 --url http://localhost:8000 >"$LOG_FILE" 2>&1 &
CLOUDFLARED_PID=$!

PUBLIC_URL=""
for ((attempt = 1; attempt <= 60; attempt++)); do
  PUBLIC_URL="$(grep -Eo 'https://[a-zA-Z0-9-]+\.trycloudflare\.com' "$LOG_FILE" | head -n 1 || true)"
  if [[ -n "$PUBLIC_URL" ]]; then
    break
  fi

  CLOUDFLARED_STATE="$(ps -p "$CLOUDFLARED_PID" -o stat= 2>/dev/null || true)"
  if [[ -z "$CLOUDFLARED_STATE" || "$CLOUDFLARED_STATE" == Z* ]]; then
    wait "$CLOUDFLARED_PID" 2>/dev/null || true
    echo "cloudflared exited before creating a public URL. Recent log:"
    tail -n 20 "$LOG_FILE"
    exit 1
  fi
  sleep 1
done

if [[ -z "$PUBLIC_URL" ]]; then
  echo "Timed out waiting for the trycloudflare.com URL. Recent log:"
  tail -n 20 "$LOG_FILE"
  exit 1
fi

printf '\n==============================================\n'
printf 'PUBLIC URL: %s\n' "$PUBLIC_URL"
printf 'Press Ctrl+C to stop the app and close this link.\n'
printf '==============================================\n\n'

wait "$CLOUDFLARED_PID"
