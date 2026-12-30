#!/usr/bin/env python3
"""WRF v1 adapter for childcare: converts this server's childcare[]
source shape (raw Socrata rows from NY OCFS, NYC DOHMH or Delaware
OCCL, or the server's normalized record shape) into Watchlist Roster
Format v1 rows.

Usage:
  python3 wrf_adapter.py                 # fetch 3 real records live, write wrf-sample.json
  python3 wrf_adapter.py childcare.json  # convert a childcare[] JSON file, print rows

The shared alerts worker consumes WRF rows produced here; its contract
is unchanged. WRF shares a format, never rosters: no customer data
lives here. Childcare capability events: status_change,
violation_increase, expiry_30d.
"""
import json
import os
import sys
import time
import urllib.request
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
EVENTS = ["status_change", "violation_increase", "expiry_30d"]


def get(url, tries=4):
    last = None
    for _ in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "childcare-wrf-adapter/1.0"})
            with urllib.request.urlopen(req, timeout=90) as resp:
                return json.loads(resp.read().decode())
        except Exception as e:
            last = e
            time.sleep(3)
    raise last


def row(fleet_ref, name, jurisdiction, attributes):
    return {
        "roster_id": None,
        "entity": {
            "kind": "facility",
            "fleet_ref": fleet_ref,
            "display_name": name,
            "jurisdiction": jurisdiction,
            "attributes": attributes,
        },
        "watch": {"events": list(EVENTS), "channels": ["webhook", "email"]},
    }


def from_raw(source, r):
    """Raw Socrata row -> WRF row. source in {ny, nyc, de}."""
    if source == "ny":
        return row(
            f"childcare:NY:{r.get('facility_id')}", r.get("facility_name"), "NY",
            {"provider_id": f"NY:{r.get('facility_id')}", "license_type": None,
             "license_type_code": r.get("program_type"), "license_status": r.get("facility_status"),
             "capacity_total": int(r["total_capacity"]) if r.get("total_capacity") else None,
             "city": r.get("city"), "zip": r.get("zip_code"),
             "license_expiry": (r.get("license_expiration_date") or "")[:10] or None,
             "source_dataset": "data.ny.gov/cb42-qumz"})
    if source == "nyc":
        dc = r.get("dcid") or r.get("dc_id")
        return row(
            f"childcare:NY:{dc}", r.get("program_name") or r.get("centername"), "NY",
            {"provider_id": f"NY:{dc}", "license_type": r.get("facility_type") or r.get("childcaretype"),
             "license_type_code": r.get("program_type") or r.get("programtype"),
             "license_status": r.get("status") or "Active permit (NYC DOHMH active programs file)",
             "capacity_total": int(r["capacity"]) if r.get("capacity") else (int(r["maximumcapacity"]) if r.get("maximumcapacity") else None),
             "city": r.get("borough"), "zip": r.get("zipcode"),
             "license_expiry": (r.get("permitexp") or "")[:10] or None,
             "source_dataset": "data.cityofnewyork.us/gy3q-4tzp"})
    return row(
        f"childcare:DE:{r.get('resource_id')}", r.get("resource_name"), "DE",
        {"provider_id": f"DE:{r.get('resource_id')}", "license_type": r.get("resource_type"),
         "license_type_code": None, "license_status": None,
         "capacity_total": int(r["capacity"]) if r.get("capacity") else None,
         "city": r.get("site_city"), "zip": r.get("site_zip_code"),
         "license_expiry": None,
         "source_dataset": "data.delaware.gov/iuzd-3dbt"})


def from_normalized(p):
    """The server's normalized provider record -> WRF row."""
    return row(p["fleet_ref"], p.get("name"), p.get("state"),
               {"provider_id": p.get("id"), "license_type": p.get("license_type"),
                "license_type_code": p.get("license_type_code"),
                "license_status": p.get("license_status"),
                "capacity_total": p.get("capacity_total"), "city": p.get("city"),
                "zip": p.get("zip"), "license_expiry": p.get("license_expiry"),
                "source_dataset": p.get("source_dataset")})


def detect_and_convert(rec):
    if "fleet_ref" in rec:
        return from_normalized(rec)
    if "facility_id" in rec:
        return from_raw("ny", rec)
    if "resource_id" in rec:
        return from_raw("de", rec)
    if "dcid" in rec or "dc_id" in rec:
        return from_raw("nyc", rec)
    raise ValueError(f"unrecognized childcare record shape: {sorted(rec.keys())}")


def live_sample():
    ny = get("https://data.ny.gov/resource/cb42-qumz.json?" + urllib.parse.urlencode({"facility_id": "17425"}))
    de = get("https://data.delaware.gov/resource/iuzd-3dbt.json?" + urllib.parse.urlencode({"resource_id": "27399"}))
    nyc = get("https://data.cityofnewyork.us/resource/gy3q-4tzp.json?" + urllib.parse.urlencode({"dcid": "DC40087"}))
    return [from_raw("ny", ny[0]), from_raw("de", de[0]), from_raw("nyc", nyc[0])]


if __name__ == "__main__":
    if len(sys.argv) > 1:
        records = json.load(open(sys.argv[1]))
        print(json.dumps([detect_and_convert(r) for r in records], indent=1))
    else:
        rows = live_sample()
        with open(os.path.join(HERE, "wrf-sample.json"), "w") as f:
            json.dump(rows, f, indent=1)
        print(f"wrote wrf-sample.json with {len(rows)} rows")
        for r in rows:
            print(r["entity"]["fleet_ref"], "|", r["entity"]["display_name"])
