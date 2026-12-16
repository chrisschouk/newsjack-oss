#!/usr/bin/env python3
"""
Score recent Jacks from the current enforcement path for shipped slop.

Read-only. Invoked by scripts/checks/shipped-slop.mjs. Exit codes:
  0  median recent score is clean
  1  median is dirty (or known tells remain after scrub simulation)
  2  could not tell (missing credentials / query failed)
"""

from __future__ import annotations

import json
import os
import statistics
import sys
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from score import SLOP_SCORE_LIMIT, score_slop  # noqa: E402

SUPABASE_URL = os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or os.environ.get("SUPABASE_URL")
SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
LIMIT = int(os.environ.get("SHIPPED_SLOP_LIMIT", "20"))


def fetch_recent() -> list[dict]:
    if not SUPABASE_URL or not SERVICE_KEY:
        raise RuntimeError("missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")
    path = (
        f"generated_content?select=id,content,generation_settings,created_at"
        f"&generation_settings=not.is.null&order=created_at.desc&limit={LIMIT}"
    )
    req = urllib.request.Request(
        f"{SUPABASE_URL.rstrip('/')}/rest/v1/{path}",
        headers={
            "apikey": SERVICE_KEY,
            "Authorization": f"Bearer {SERVICE_KEY}",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.loads(res.read().decode("utf-8"))


def main() -> int:
    try:
        rows = fetch_recent()
    except Exception as err:  # noqa: BLE001 — probe must never crash the runner
        print(json.dumps({"ok": None, "summary": f"could not check: {err}", "detail": []}))
        return 2

    if not rows:
        print(
            json.dumps(
                {
                    "ok": None,
                    "summary": "no Jacks from the current enforcement path to score",
                    "detail": [],
                }
            )
        )
        return 2

    scores: list[int] = []
    dirty: list[str] = []
    for row in rows:
        content = row.get("content") or ""
        # Strip a trailing attribution block so a Source: line does not inflate counts.
        body = content.split("\n\nSource:", 1)[0].strip()
        result = score_slop(body)
        scores.append(result.score)
        if result.score >= SLOP_SCORE_LIMIT:
            cats = ",".join(sorted({h.category for h in result.hits}))
            dirty.append(f"{row['id'][:8]} score={result.score} ({cats})")

    median = statistics.median(scores)
    ok = median < SLOP_SCORE_LIMIT
    summary = (
        f"median slop score {median} across {len(scores)} recent Jacks"
        + ("" if ok else f"; {len(dirty)} dirty")
    )
    print(json.dumps({"ok": ok, "summary": summary, "detail": dirty[:10], "median": median}))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
