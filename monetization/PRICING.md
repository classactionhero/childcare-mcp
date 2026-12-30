# Pricing: Childcare Licensing + Inspection Intelligence MCP

Payer: multi-site childcare operators and enrollment/discovery
platforms. Parents are users of the data, never the payer. The
pricing anchor is the operator software budget that already exists:
$100-400 per month per center for ops software (Procare from about
$150/mo per center, used by 37,000+ programs; Brightwheel reported
at $200-400/mo for centers under 75 children; SWEEP2.md P3, Dec 2026
buyer guides). This server prices as a small line inside that
budget, not a new budget.

## Tiers

- Free (anonymous): 25 tool calls per day. A free fleet API key
  raises this to 1,000 calls per day and works across the fleet.
  For evaluation only.
- Per-center monitoring: $9 per center per month, minimum 5
  centers. For a single operator watching its own centers: license
  status verdicts, expiry watch (WRF events status_change,
  violation_increase, expiry_30d), and market benchmarks for each
  center's city. At $9 against a $100-400 ops budget, one avoided
  licensing lapse pays for years of monitoring.
- Operator group: $99 per month for up to 25 centers, then $4 per
  additional center per month. Adds roster-wide check_roster runs,
  worst-first center ranking, and quarterly coverage notes.
- Platform data license: $499 per month. For enrollment and
  discovery platforms embedding the MCP server or its verdict feed
  for their own users. See LICENSE-OFFER.md.
- Enterprise: custom. Multi-state groups over 200 centers, invoice
  billing, custom refresh cadence.

## Why this price holds

About 95,000 licensed US childcare establishments sit in public
state registers, and no MCP server served this data at launch
(Dec 28, 2026 sweep found zero supply). The compliance burden is
not optional for operators: a suspended or lapsed license closes a
center. The free tier proves the data; the paid tiers sell the
watching (roster verdicts, change events, benchmarks), which is
the part a compliance lead cannot do by hand across 25 centers.

## Guardrails

- No per-parent fees, ever. Parents are never the customer.
- No paid placement: provider order in search and benchmark output
  is data order only and is never sold.
- Coverage honesty: pricing applies to the v1 states (NY, DE).
  New states unlock only under the scale-up gate in STATUS.md
  (one named payer signal), never by upsell promises.
