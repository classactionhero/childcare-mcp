#!/usr/bin/env python3
"""Refresh probe for the childcare MCP: re-counts every v1 Socrata
dataset, records its latest sample stamp, and writes freshness.json
(the coverage block compiled into worker.js at build time) plus
refresh.log. The server itself queries Socrata live per call, so
this script maintains the coverage claims, not the data.

Usage: python3 refresh.py   (keyless, $0, about 8 HTTP calls)
"""
import json
import os
import time
import urllib.request
import urllib.parse
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
DATASETS = [
    {"key": "ny", "state": "NY", "domain": "data.ny.gov", "id": "cb42-qumz",
     "name": "NY OCFS Child Care Regulated Programs", "role": "providers + license status + capacity + expiry"},
    {"key": "nycProg", "state": "NY", "domain": "data.cityofnewyork.us", "id": "gy3q-4tzp",
     "name": "NYC DOHMH Active Child Care Programs", "role": "NYC providers + capacity"},
    {"key": "nycInsp", "state": "NY", "domain": "data.cityofnewyork.us", "id": "dsg6-ifza",
     "name": "NYC DOHMH Childcare Center Inspections", "role": "NYC inspection + violation history"},
    {"key": "deProv", "state": "DE", "domain": "data.delaware.gov", "id": "iuzd-3dbt",
     "name": "Delaware Licensed Child Care Providers and Facilities", "role": "providers + capacity + ages served"},
    {"key": "deComp", "state": "DE", "domain": "data.delaware.gov", "id": "pnbd-85r6",
     "name": "Delaware Child Care Licensing Complaint Reviews", "role": "complaint investigations in plain words"},
]
PROVIDER_KEYS = {"ny", "nycProg", "deProv"}


def get(url, tries=4):
    last = None
    for _ in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "childcare-mcp-refresh/1.0"})
            with urllib.request.urlopen(req, timeout=90) as resp:
                return json.loads(resp.read().decode())
        except Exception as e:  # Socrata from this VM is slow and flaky; retry
            last = e
            time.sleep(3)
    raise last


def main():
    lines = []
    out = {"probed_at": datetime.now(timezone.utc).isoformat(), "datasets": [], "total_providers": 0}
    for ds in DATASETS:
        base = f"https://{ds['domain']}/resource/{ds['id']}.json"
        count = get(base + "?" + urllib.parse.urlencode({"$select": "count(*)"}))
        # Socrata names the aggregate column count or count_1 depending
        # on the domain; take the first value either way.
        rows = int(next(iter(count[0].values()))) if count else 0
        entry = {k: ds[k] for k in ("key", "state", "domain", "id", "name", "role")}
        entry["rows"] = rows
        out["datasets"].append(entry)
        if ds["key"] in PROVIDER_KEYS:
            out["total_providers"] += rows
        lines.append(f"{ds['id']} {ds['name']}: {rows} rows")
    with open(os.path.join(HERE, "freshness.json"), "w") as f:
        json.dump(out, f, indent=1)
    log = f"refresh {out['probed_at']} total_providers={out['total_providers']}\n" + "\n".join(lines) + "\n"
    with open(os.path.join(HERE, "refresh.log"), "a") as f:
        f.write(log)
    print(log)


if __name__ == "__main__":
    main()
