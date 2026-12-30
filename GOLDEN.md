# GOLDEN: Childcare Licensing + Inspection Intelligence MCP (08-childcare)

Written BEFORE the tools were built, from live Socrata probes on
2026-12-28 (probe/ in this folder). Each case lists the expected
result the built server must reproduce. Data is live Socrata, so
counts tied to daily-updated datasets may drift by a few rows; the
named records and historical inspection/complaint rows are stable.

## G1. search_providers(state="NY", name="Little Rascals")
Expected: at least 1 match, including Little Rascals Playschool,
facility_id 17425, New Rochelle, NY 10801, id "NY:17425",
fleet_ref "childcare:NY:17425", plus a ready wrf_row.

## G2. provider_detail(provider_id="NY:17425")
Expected: verdict LICENSED first. Little Rascals Playschool,
facility_status "License", program_type code "GFDC",
license_expiration_date 2027-04-23, total_capacity 16,
capacity_description "12 children, ages 6 weeks to 12 years AND 4
additional school-aged children", city New Rochelle, zip 10801,
phone (914)576-0413, fleet_ref and wrf_row present.

## G3. provider_detail(provider_id="DE:27399")
Expected: verdict LICENSE ISSUES first, because the Delaware
complaint record for this provider carries Substantiated reviews
inside the last 24 months. YMCA of Delaware / Central Branch YMCA
Children's Corner 1, Wilmington, DE 19801, capacity 99, ages
"6 weeks through 6 years.", fleet_ref "childcare:DE:27399",
wrf_row present. The payload states that Delaware publishes no
license expiry field, so expiry is null, never invented.

## G4. inspection_history(provider_id="DE:27399")
Expected: 11 complaint reviews, most recent first, most recent
completed 2026-11-09 with result "No Evidence to Substantiate with
Concern". Exactly 3 reviews with result "Substantiated"
(2022-09-15, 2025-03-18, 2026-10-07). Summaries are the Delaware
OCCL investigation_conclusion text from the dataset itself,
truncated for length, never rewritten. Trend verdict names the
substantiated count.

## G5. inspection_history(provider_id="NY:DC40087")
Expected: NYC DOHMH history for Grand Street Settlement Inc
(permit 105915, Brooklyn 11220, status Permitted, capacity 46).
At least 1 dated inspection record is returned from dataset
dsg6-ifza, most recent first, with the dataset's own fields.

## G6. inspection_history(provider_id="NY:DC17250")
Expected: NYC DOHMH history for Committee for Early Childhood
Development Head Start (permit 8199, Queens 11436, status
Permitted, capacity 240). 9 history rows in the source. Most recent
inspection date 2023-04-21 carries CRITICAL violations whose
plain-words summaries are the dataset's own regulationsummary text
(for example the hand wash sink summary citing health code
subsection 47.43(e)), plus clean visits in 2022 and 2020 whose
summary reads "There were no new violations observed at the time of
this inspection/visit." Duplicate rows in the source are deduped.
Provider verdict for this facility is LICENSE ISSUES under the
PREFLIGHT rule (CRITICAL violations present; no PUBLIC HEALTH
HAZARD rows, so the verdict rests on the critical count and is
explained in the payload).

## G7. market_benchmark(state="DE", city="Wilmington")
Expected: 319 providers in Wilmington (daily-updated dataset, small
drift allowed), average capacity about 66.4, a median capacity, and
the share of Wilmington providers with a Substantiated complaint
review. With provider_id="DE:27399" the same call places the YMCA
(capacity 99, LICENSE ISSUES) against that market.

## G8. search_providers(state="NY", name="Zzz Nonexistent Academy")
Expected: honest empty result, count 0, verdict NOT FOUND. No
records invented, no near matches presented as matches.

## G9. coverage()
Expected: v1 states NY and DE with dataset ids and counts
(NY OCFS cb42-qumz 16,908 programs; NYC programs gy3q-4tzp 2,752;
NYC inspections dsg6-ifza 27,828; DE providers iuzd-3dbt 1,228;
DE complaint reviews pnbd-85r6 2,302; counts drift slightly with
daily updates), freshness stamps, and the gated states list
(CT, CO, TX, FL, CA, IL, MD, WA, DC, NJ) marked as awaiting the
payer signal under the scale-up gate.

## G10. WRF cross-kind roster (fleet addition, 2026-12-28)
- Call A: add_to_roster {fleet_ref: "childcare:NY:17425"} returns
  the canonical WRF row for Little Rascals Playschool: kind
  "facility", jurisdiction "NY", watch events exactly
  ["status_change", "violation_increase", "expiry_30d"].
- Call B: check_roster {roster: ["license-roster:CO-DORA:19190",
  "license-roster:CT-ELICENSE:13734", "restaurant-risk:NYC:40362758",
  "childcare:NY:17425"]} returns summary counts first, then one row
  per input: the two license refs and the restaurant ref report
  FOREIGN_REF with the owning server named (license-roster,
  restaurant-risk); the childcare ref gets a real verdict,
  LICENSED, with as_of and source. Nothing is dropped.
- Call C: add_to_roster {fleet_ref: "restaurant-risk:NYC:40362758"}
  returns a clean error naming the restaurant-risk MCP server.
