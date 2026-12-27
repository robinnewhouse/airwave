#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
url="http://127.0.0.1:3417"
if curl --max-time 2 -fsS "$url" 2>/dev/null | grep -q 'Airwave · Gesture instrument'; then
  open "$url"
  exit 0
fi
node server.mjs &
server=$!
trap 'kill "$server" 2>/dev/null' EXIT
for i in {1..30}; do
  if curl --max-time 1 -fsS "$url" 2>/dev/null | grep -q 'Airwave · Gesture instrument'; then
    open "$url"
    echo 'Airwave is running. Leave this window open while playing.'
    wait "$server"
    exit
  fi
  sleep .2
done
echo 'Could not start Airwave. Check port 3417.'
