#!/bin/sh
# Print host, port and database name only. Never print userinfo.
set -e
python3 - <<'PY'
import os, sys, urllib.parse

url = os.environ.get("DATABASE_URL", "")
if not url:
    print("Life slice DATABASE_URL is missing.", file=sys.stderr)
    sys.exit(1)
parsed = urllib.parse.urlparse(url)
name = urllib.parse.unquote(parsed.path.lstrip("/").split("/")[0] or "")
host = parsed.hostname or ""
port = str(parsed.port or "")
print(f"life_db host={host} port={port} name={name}")
expected = os.environ.get("MK_LIFE_EXPECT_DB", "mk_life_phase2c")
allowed = {"mk_life_phase2c", "mk_life_phase2c_prelife", "mk_life_phase2c_rollback"}
if host not in ("127.0.0.1", "localhost") or port != "5433" or name != expected or name not in allowed:
    print("Life slice database is not the authorized local target.", file=sys.stderr)
    sys.exit(1)
PY
