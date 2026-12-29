#!/bin/sh
# Collect described pictures, then describe them with local models. Safe to run again: it continues where it stopped.
set -eu
cd "$(dirname "$0")/.."
DATA="${1:-.local/picture-test}"
MODEL="${2:-qwen3-vl:2b-instruct}"
export OLLAMA_HOST=127.0.0.1:11434
OLLAMA=ollama
[ -x .local/ollama/ollama ] && OLLAMA=.local/ollama/ollama

NODE=node
if ! command -v node >/dev/null; then
  NODE="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"
  [ -x "$NODE" ] || { echo 'Node.js 20 or newer is needed.'; exit 1; }
fi
[ -d pilot/browser/node_modules ] || npm install --prefix pilot/browser
# 25 pictures are enough for a first look. Set MORE=1 to collect up to 100.
HAVE=$(cat "$DATA/pictures.jsonl" 2>/dev/null | wc -l)
if [ "${MORE:-}" = 1 ] || [ "$HAVE" -lt 25 ]; then "$NODE" pilot/browser/pictures.mjs --out "$DATA"; fi

if ! curl -s "http://$OLLAMA_HOST/api/version" >/dev/null; then
  ./pilot/serve.sh > .local/picture-ollama.log 2>&1 &
  SERVER=$!
  trap 'kill $SERVER 2>/dev/null' EXIT INT TERM
  for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do curl -s "http://$OLLAMA_HOST/api/version" >/dev/null && break; sleep 1; done
fi
"$OLLAMA" show "$MODEL" >/dev/null 2>&1 || "$OLLAMA" pull "$MODEL"
"$OLLAMA" show qwen2.5:1.5b >/dev/null 2>&1 || "$OLLAMA" pull qwen2.5:1.5b
python3 pilot/describe.py --data "$DATA" --vision "$MODEL"
