#!/usr/bin/env python3
"""Apply a .sql file to a D1 database through the Cloudflare HTTP API.
Splits on semicolons at end-of-statement and posts each statement separately."""
import json
import os
import re
import sys
import urllib.request

acc, dbid, path = sys.argv[1], sys.argv[2], sys.argv[3]
token = open(os.environ.get(
    "TOKEN_FILE",
    "/home/sandbox/.vault/cloudflare-api-token-instinct-deploy-388d5f/password",
)).read().strip()

sql = open(path, encoding="utf-8").read()

# strip line comments, then split on statement terminators
lines = [ln for ln in sql.splitlines() if not ln.strip().startswith("--")]
body = "\n".join(lines)
stmts = [s.strip() for s in re.split(r";\s*\n", body) if s.strip()]

url = f"https://api.cloudflare.com/client/v4/accounts/{acc}/d1/database/{dbid}/query"
for s in stmts:
    req = urllib.request.Request(
        url,
        data=json.dumps({"sql": s}).encode(),
        headers={"Authorization": f"Bearer {token}", "content-type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            out = json.load(r)
    except urllib.error.HTTPError as e:
        print("FAILED:", s[:120], e.read().decode()[:400], file=sys.stderr)
        sys.exit(1)
    if not out.get("success"):
        print("FAILED:", s[:120], json.dumps(out.get("errors"))[:400], file=sys.stderr)
        sys.exit(1)
    print("  ok:", " ".join(s.split())[:70])
print(f"applied {len(stmts)} statements from {os.path.basename(path)}")
