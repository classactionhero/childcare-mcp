# STATUS: Childcare Licensing + Inspection Intelligence MCP (08-childcare)

Updated: 2026-12-28. State: LIVE, verified, registry published.

## Live

- URL: https://childcare-mcp.jzeichner.workers.dev/mcp
- Registry name: app.classactionhero/childcare-intel, version 1.0.0
- Tools (7): search_providers, provider_detail, inspection_history,
  market_benchmark, coverage, add_to_roster, check_roster
- Architecture: live Socrata query per call (no D1, no snapshot).
  refresh.py ran once end to end (refresh.log, freshness.json):
  coverage probed 2026-12-28T22:59Z.

## V1 states and counts (probe 2026-12-28, daily-updated sources)

- NY OCFS (data.ny.gov cb42-qumz): 16,908 programs. License 11,780,
  Registration 4,996, Pending Revocation 92, Suspended 18.
- NYC DOHMH programs (gy3q-4tzp): 2,752. NYC inspections
  (dsg6-ifza): 27,828 records (historical file, updated 2026-02-11).
- DE OCCL providers (iuzd-3dbt): 1,228. DE complaint reviews
  (pnbd-85r6): 2,302.
- Total provider records: 20,888.

## Golden and verify

- GOLDEN.md: 10 cases written before the build from real probe
  rows (probe/ folder), including the WRF cross-kind roster case.
- Live spot checks agree: provider_detail NY:17425 LICENSED with
  expiry 2027-04-23 and capacity 16; DE:27399 LICENSE ISSUES (2
  Substantiated reviews in the last 24 months, 3 all-time, 11
  reviews total); Wilmington benchmark 319 centers, average
  capacity 66.4, median 50, 31.3% with a Substantiated review;
  unknown provider returns honest NOT FOUND.
- Chassis verify (standard _chassis-verify.py, unmodified) against
  the live server with calls.json: RESULT: ALL PASS (verify.log).
  Note: the VM egress proxy intermittently dropped urllib
  connections during verification (RemoteDisconnected); attempts
  1-3 died on transport, attempt 4 completed ALL PASS. The drops
  are a VM-side transport artifact, not server errors; curl and
  manual JSON-RPC calls answered cleanly throughout.
- One known data quirk: NYC permit 105915 (Grand Street
  Settlement) has a single inspections-file row with no
  inspectiondate, so its history verdict reports most recent as
  null. Honest to the source file; not a server bug.

## WRF v1

- fleet_ref: childcare:STATE:id (childcare:NY:17425,
  childcare:NY:DC40087, childcare:DE:27399).
- Every provider-bearing tool returns fleet_ref plus a ready
  wrf_row. Capability events: status_change, violation_increase,
  expiry_30d (also named in the registry description).
- add_to_roster validates against live data; sibling refs return a
  clean error naming the right server. check_roster returns
  summary counts first, then per-row verdicts; sibling rows report
  FOREIGN_REF with the owning server named, never dropped.
  Golden G10 passed live: 3 FOREIGN_REF + 1 LICENSED.
- wrf_adapter.py ran on real data: wrf-sample.json holds 3 rows
  (NY:17425, DE:27399, NY:DC40087).
- Alerts: the fleet alerts worker contract for this server is in
  ALERTS-INTEGRATION.md (sources.childcare[] shape). Webhook
  delivery is live-capable fleet-wide; email alerts wait on the
  Brevo authorized-IP fix, a Jordan dashboard step. No sends made.

## Registry

- Published 2026-12-28: app.classactionhero/childcare-intel 1.0.0
  (mcp-publisher, DNS login for classactionhero.app; the publisher
  takes the hex key value from key.hex, not key.pem, and the
  registry caps descriptions at 100 characters, so server.json
  carries the short description with the WRF events named).
- Read back: registry search for "childcare" returns
  app.classactionhero/childcare-intel with status active
  (registry-readback.json).

## Monetization (staged only, no sends)

- monetization/PRICING.md: per-center monitoring $9/center/mo
  against the $100-400/mo/center ops budgets, operator group
  $99/mo, platform license $499/mo.
- monetization/MARKETPLACES.md: API.market and MCPize copy.
- monetization/LICENSE-OFFER.md: $499/mo B2B license draft for
  enrollment platforms and operator groups, with v1 coverage
  stated honestly. Draft only, not sent.

## THE GATE (verbatim from PROGRAM.md, Jordan 2026-12-28)

P3 v1 ships full tool shape over the first states with clean
Socrata/state data (named in its PREFLIGHT.md). SCALE-UP beyond the
v1 states is GATED on one named platform/operator payer signal (a
reply, a pilot conversation, or a license inquiry from a multi-site
operator or enrollment platform). No payer signal by 2027-02-28:
no new states, v1 stays as-is or is killed per its kill criterion.
The gate is on expansion, never on shipping v1.

Gated states awaiting the payer signal: CT, CO, TX, FL, CA, IL,
MD, WA, DC, NJ. First expansion candidate: CT (clean program
register; violations file is codes without descriptions, to be
solved with the state's own codebook only).

## Kill criterion and first dollar deadline

First-dollar deadline: 2027-02-28. Kill criterion: no named
platform/operator payer signal by 2027-02-28 means no new states;
if also under 100 external calls, kill and fold the dataset into
local-services.

## Blockers

- None for v1. Named non-blockers: NY OCFS inspection detail is
  portal-only (never scraped, v2); MD, IL and DC catalog probes
  timed out from this network and are recorded as
  unprobed-to-depth, not absent; Glama listing claim is a Jordan
  step; email alert delivery waits on the fleet Brevo IP fix
  (Jordan dashboard step, see ALERTS-INTEGRATION.md).

Chassis: 1.1.1 (fleet single-source, adopted 2026-12-28, missing-items WS2; pointers + key rollup + skills serving + /privacy live, golden verify ALL PASS post-deploy).
