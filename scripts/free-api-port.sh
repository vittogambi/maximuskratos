#!/bin/sh
# Daily dev stays on port 4000. If something is already listening, stop and say which process.
pids=$(lsof -tiTCP:4000 -sTCP:LISTEN 2>/dev/null || true)
if [ -z "$pids" ]; then
  exit 0
fi

echo "Port 4000 is already in use. The API does not move to another port."
for pid in $pids; do
  echo "  pid $pid: $(ps -p "$pid" -o command= 2>/dev/null || echo unknown)"
done
exit 1
