# Privacy — Childcare Licensing and Inspection Intelligence MCP

Last updated December 28, 2026.

Operated by Class Action Hero. Contact: classactionherohq@proton.me
MCP endpoint: https://childcare-mcp.jzeichner.workers.dev/mcp
Registry name: app.classactionhero/childcare-intel

## Cookies

**This server sets no cookies.** Cloudflare, which hosts the
server, may set cookies under its own policy.

## What the server receives when you call it

- **Tool-call arguments**: state, city, zip, provider names, and
  provider ids. Names and locations you send are forwarded to the
  state's Socrata open-data endpoint as the query, because the
  server queries the state datasets live and holds no local copy.
- **Tool-call metadata**: per-tool and per-day call counts in
  aggregate (fleet ToolStats store, operator-only).
- **API key identifier, if you use a key.** Anonymous callers are
  limited to 25 tool calls per day per IP address. A free fleet API
  key raises the limit to 1,000 per day; keyed callers are counted
  by a SHA-256 hash prefix of the key. The raw key is never stored
  or logged by this server. Keys are issued at
  https://classactionhero.app/api/ .

## What the server does not do

No sale of data. No advertising or third-party trackers. Provider
records are public licensing records about establishments.
Inspection and complaint text is served in the dataset's own words;
violation codes are shown labeled as codes and their meanings are
never invented. This server publishes no personal information about
children or families; the source datasets contain none.

## Retention

Aggregate per-tool, per-day counts, and per-key-hash daily limit
counters. Queries are processed at call time against the live state
datasets. Deletion or correction requests:
classactionherohq@proton.me. Corrections to licensing records
belong to the publishing state agency.

## What this server's tools access

search_providers, provider_detail (LICENSED / LICENSE ISSUES /
NOT FOUND verdict first), inspection_history, market_benchmark,
coverage, and the WRF v1 watchlist tools add_to_roster and
check_roster (sibling-server refs report FOREIGN_REF with the
owner named).

## Data sources

State open data via Socrata, queried live at call time: New York
OCFS regulated programs (data.ny.gov cb42-qumz); New York City
DOHMH programs and inspections (data.cityofnewyork.us gy3q-4tzp
and dsg6-ifza); Delaware OCCL providers and complaint reviews
(data.delaware.gov iuzd-3dbt and pnbd-85r6). 20,888 provider
records at the 2026-12-28 launch probe. Coverage is NY and DE in
v1; additional states are gated and listed by the coverage tool.
