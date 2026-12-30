// Live Socrata architecture (see PREFLIGHT.md): the Worker queries
// state open-data SODA endpoints per tool call. Nothing is baked
// except the coverage block written by refresh.py.

const DS = {
  ny: { domain: "data.ny.gov", id: "cb42-qumz", label: "NY OCFS Child Care Regulated Programs" },
  nycProg: { domain: "data.cityofnewyork.us", id: "gy3q-4tzp", label: "NYC DOHMH Active Child Care Programs" },
  nycInsp: { domain: "data.cityofnewyork.us", id: "dsg6-ifza", label: "NYC DOHMH Childcare Center Inspections" },
  deProv: { domain: "data.delaware.gov", id: "iuzd-3dbt", label: "Delaware Licensed Child Care Providers and Facilities" },
  deComp: { domain: "data.delaware.gov", id: "pnbd-85r6", label: "Delaware Child Care Licensing Complaint Reviews" },
};
const COVERAGE = {
 "probed_at": "2026-12-28T22:59:21.263179+00:00",
 "datasets": [
  {
   "key": "ny",
   "state": "NY",
   "domain": "data.ny.gov",
   "id": "cb42-qumz",
   "name": "NY OCFS Child Care Regulated Programs",
   "role": "providers + license status + capacity + expiry",
   "rows": 16908
  },
  {
   "key": "nycProg",
   "state": "NY",
   "domain": "data.cityofnewyork.us",
   "id": "gy3q-4tzp",
   "name": "NYC DOHMH Active Child Care Programs",
   "role": "NYC providers + capacity",
   "rows": 2752
  },
  {
   "key": "nycInsp",
   "state": "NY",
   "domain": "data.cityofnewyork.us",
   "id": "dsg6-ifza",
   "name": "NYC DOHMH Childcare Center Inspections",
   "role": "NYC inspection + violation history",
   "rows": 27828
  },
  {
   "key": "deProv",
   "state": "DE",
   "domain": "data.delaware.gov",
   "id": "iuzd-3dbt",
   "name": "Delaware Licensed Child Care Providers and Facilities",
   "role": "providers + capacity + ages served",
   "rows": 1228
  },
  {
   "key": "deComp",
   "state": "DE",
   "domain": "data.delaware.gov",
   "id": "pnbd-85r6",
   "name": "Delaware Child Care Licensing Complaint Reviews",
   "role": "complaint investigations in plain words",
   "rows": 2302
  }
 ],
 "total_providers": 20888
};
const GATED_STATES = ["CT", "CO", "TX", "FL", "CA", "IL", "MD", "WA", "DC", "NJ"];
const WRF_EVENTS = ["status_change", "violation_increase", "expiry_30d"];
const SODA_SOURCE = "NY OCFS, NYC DOHMH and Delaware OCCL open data via Socrata SODA (live query)";

let CACHE = null;
async function loadData(env) {
  if (!CACHE) CACHE = { coverage: COVERAGE, gated: GATED_STATES };
  return CACHE;
}
function dataBlock(data) {
  const c = (data && data.coverage) || COVERAGE;
  return {
    mode: "live Socrata queries at call time",
    states: ["NY", "DE"],
    datasets: c.datasets,
    total_providers: c.total_providers,
    coverage_probed_at: c.probed_at,
  };
}
async function dataBlockSafe(env) {
  try { return dataBlock(await loadData(env)); } catch { return { states: ["NY", "DE"], total_providers: 0 }; }
}

async function soda(ds, params) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  }
  const url = `https://${ds.domain}/resource/${ds.id}.json?${qs.toString()}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "childcare-mcp/1.0 (https://childcare-mcp.jzeichner.workers.dev/mcp)", Accept: "application/json" },
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`Socrata ${ds.id} HTTP ${res.status}`);
  const body = await res.json();
  if (!Array.isArray(body)) throw new Error(`Socrata ${ds.id} returned a non-array body`);
  return body;
}
function esc(s) { return String(s).replace(/'/g, "''"); }
function up(s) { return String(s || "").toUpperCase(); }
function d10(s) { return s ? String(s).slice(0, 10) : null; }
function intOrNull(v) { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; }

function normNY(r) {
  return {
    id: "NY:" + r.facility_id, fleet_ref: "childcare:NY:" + r.facility_id,
    state: "NY", source_dataset: "data.ny.gov/cb42-qumz",
    name: r.facility_name || null, city: r.city || null, zip: r.zip_code || null,
    county_or_borough: r.county || null, phone: r.phone_number || null,
    provider_name: r.provider_name || null,
    license_type: null, license_type_code: r.program_type || null,
    license_status: r.facility_status || null,
    license_issued: d10(r.license_issue_date), license_expiry: d10(r.license_expiration_date),
    opened: d10(r.facility_opened_date),
    capacity_total: intOrNull(r.total_capacity),
    capacities: { infant: intOrNull(r.infant_capacity), toddler: intOrNull(r.toddler_capacity), preschool: intOrNull(r.preschool_capacity), school_age: intOrNull(r.school_age_capacity) },
    ages_served: r.capacity_description || null, capacity_description: r.capacity_description || null,
  };
}
function normNYCProg(r) {
  return {
    id: "NY:" + r.dcid, fleet_ref: "childcare:NY:" + r.dcid,
    state: "NY", source_dataset: "data.cityofnewyork.us/gy3q-4tzp",
    name: r.program_name || null, city: r.borough || null, zip: r.zipcode || null,
    county_or_borough: r.borough || null, phone: r.phone || null,
    address: r.address || null, permit_number: r.permit_number || null,
    license_type: r.facility_type || null, license_type_code: r.program_type || null,
    license_status: "Active permit (NYC DOHMH active programs file)",
    license_issued: null, license_expiry: null,
    capacity_total: intOrNull(r.capacity), capacities: null,
    ages_served: r.age_range || null, capacity_description: null,
  };
}
function normNYCInsp(r) {
  return {
    id: "NY:" + r.dc_id, fleet_ref: "childcare:NY:" + r.dc_id,
    state: "NY", source_dataset: "data.cityofnewyork.us/dsg6-ifza",
    name: r.centername || null, city: r.borough || null, zip: r.zipcode || null,
    county_or_borough: r.borough || null, phone: r.phone || null,
    address: [r.building, r.street].filter(Boolean).join(" ") || null,
    permit_number: r.permitnumber || null,
    license_type: r.childcaretype || null, license_type_code: r.programtype || null,
    license_status: r.status || null,
    license_issued: d10(r.datepermitted), license_expiry: d10(r.permitexp),
    capacity_total: intOrNull(r.maximumcapacity), capacities: null,
    ages_served: r.agerange || null, capacity_description: null,
  };
}
function normDE(r) {
  return {
    id: "DE:" + r.resource_id, fleet_ref: "childcare:DE:" + r.resource_id,
    state: "DE", source_dataset: "data.delaware.gov/iuzd-3dbt",
    name: r.resource_name || null, city: r.site_city || null, zip: r.site_zip_code || null,
    county_or_borough: r.site_county || null, phone: r.phone_number || null,
    address: r.site_street_address || null,
    license_type: r.resource_type || null, license_type_code: null,
    license_status: null,
    license_issued: null, license_expiry: null,
    capacity_total: intOrNull(r.capacity), capacities: null,
    ages_served: r.age_range || null, age_group: r.age_group || null,
    hours: (r.site_opens_at || r.site_closes_at) ? `${r.site_opens_at || "?"} to ${r.site_closes_at || "?"}` : null,
    injuries_report: r.injuries_report || null,
  };
}

const BAD_STATUS = /suspend|revocation|denial|revoked|denied/i;
function statusVerdict(p) {
  const s = p.license_status || "";
  if (BAD_STATUS.test(s)) return "LICENSE ISSUES";
  if (/expired/i.test(s)) return "LICENSE ISSUES";
  if (/license|registration|permitted|active/i.test(s)) return "LICENSED";
  return null;
}
function monthsAgo(n) {
  const d = new Date(); d.setMonth(d.getMonth() - n);
  return d.toISOString().slice(0, 10);
}
async function deComplaints(resourceId, limit) {
  return soda(DS.deComp, { resource_id: resourceId, $order: "investigation_completed DESC", $limit: limit || 50 });
}
function deVerdict(p, complaints) {
  const recent = complaints.filter((c) => c.investigation_result === "Substantiated" && (c.investigation_completed || "") >= monthsAgo(24));
  if (recent.length) return { verdict: "LICENSE ISSUES", reason: `${recent.length} Substantiated complaint review(s) in the last 24 months in Delaware OCCL data.` };
  return { verdict: "LICENSED", reason: "Delaware lists this record as a licensed provider type and no Substantiated complaint review appears in the last 24 months. Delaware publishes no license status or expiry field, so this verdict rests on the provider type plus the complaint record." };
}
async function nycHistory(dcId, limit) {
  const rows = await soda(DS.nycInsp, { dc_id: dcId, $order: "inspectiondate DESC", $limit: limit || 100 });
  const seen = new Set(); const out = [];
  for (const r of rows) {
    const key = [r.inspectiondate, r.violationcategory, (r.regulationsummary || "").slice(0, 80), r.healthcodesubsection].join("|");
    if (seen.has(key)) continue; seen.add(key); out.push(r);
  }
  return out;
}
function nycVerdict(p, history) {
  const base = statusVerdict(p);
  if (base === "LICENSE ISSUES") return { verdict: base, reason: `NYC DOHMH status is "${p.license_status}".` };
  if (history && history.length) {
    const latest = (history[0].inspectiondate || "").slice(0, 10);
    const bad = history.filter((r) => (r.inspectiondate || "").slice(0, 10) === latest && (r.violationcategory === "CRITICAL" || r.violationcategory === "PUBLIC HEALTH HAZARD"));
    if (bad.length) return { verdict: "LICENSE ISSUES", reason: `${bad.length} CRITICAL or PUBLIC HEALTH HAZARD violation(s) on the most recent inspection date in the data (${latest}).` };
  }
  return { verdict: "LICENSED", reason: `NYC DOHMH status is "${p.license_status}" and the most recent inspection date in the data carries no CRITICAL or PUBLIC HEALTH HAZARD violation.` };
}

// Resolve a provider by prefixed id or fleet_ref. Returns
// {provider, extra} or null. extra carries complaints (DE) or
// history (NYC) when the resolution already fetched them.
async function resolveProvider(rawId) {
  let id = String(rawId || "").trim();
  if (id.startsWith("childcare:")) id = id.slice("childcare:".length);
  if (id.startsWith("NYC:")) id = "NY:" + id.slice(4);
  const m = id.match(/^([A-Za-z]{2}):(.+)$/);
  if (!m) {
    if (/^DC\d+/i.test(id)) return resolveProvider("NY:" + id.toUpperCase());
    return null;
  }
  const st = m[1].toUpperCase(), rest = m[2];
  if (st === "DE") {
    const rows = await soda(DS.deProv, { resource_id: rest, $limit: 1 });
    if (!rows.length) return null;
    const p = normDE(rows[0]);
    const complaints = await deComplaints(rest);
    return { provider: p, complaints, verdictInfo: deVerdict(p, complaints) };
  }
  if (st === "NY" && /^DC\d+$/i.test(rest)) {
    const dc = rest.toUpperCase();
    const prog = await soda(DS.nycProg, { dcid: dc, $limit: 1 });
    const history = await nycHistory(dc);
    let p = null;
    if (prog.length) p = normNYCProg(prog[0]);
    else if (history.length) p = normNYCInsp(history[0]);
    if (!p) return null;
    if (history.length) { const hp = normNYCInsp(history[0]); p.license_status = hp.license_status; p.license_expiry = hp.license_expiry; p.permit_number = hp.permit_number; }
    return { provider: p, history, verdictInfo: nycVerdict(p, history) };
  }
  if (st === "NY") {
    const rows = await soda(DS.ny, { facility_id: rest, $limit: 1 });
    if (!rows.length) return null;
    const p = normNY(rows[0]);
    const v = statusVerdict(p);
    return { provider: p, verdictInfo: { verdict: v || "LICENSED", reason: `NY OCFS facility_status is "${p.license_status}".` } };
  }
  return null;
}
async function findByNameCity(args) {
  const hits = await searchProvidersRaw({ state: args.state, name: args.name, city: args.city, limit: 1 });
  if (!hits.length) return null;
  return resolveProvider(hits[0].id);
}
async function searchProvidersRaw(args) {
  const limit = Math.min(Math.max(parseInt(args.limit, 10) || 10, 1), 25);
  const out = [];
  const states = args.state ? [String(args.state).toUpperCase()] : ["NY", "DE"];
  for (const st of states) {
    if (st === "NY") {
      const conds = [];
      if (args.name) conds.push(`upper(facility_name) like '%${esc(up(args.name))}%'`);
      if (args.city) conds.push(`upper(city) = '${esc(up(args.city))}'`);
      if (args.zip) conds.push(`zip_code = '${esc(args.zip)}'`);
      const rows = await soda(DS.ny, { $limit: limit, $order: "facility_name", ...(conds.length ? { $where: conds.join(" AND ") } : {}) });
      out.push(...rows.map(normNY));
      const conds2 = [];
      if (args.name) conds2.push(`upper(program_name) like '%${esc(up(args.name))}%'`);
      if (args.zip) conds2.push(`zipcode = '${esc(args.zip)}'`);
      if (args.city && /^(BROOKLYN|BRONX|QUEENS|MANHATTAN|STATEN ISLAND)$/i.test(args.city)) conds2.push(`upper(borough) = '${esc(up(args.city))}'`);
      if (conds2.length || args.city) {
        const rows2 = await soda(DS.nycProg, { $limit: limit, $order: "program_name", ...(conds2.length ? { $where: conds2.join(" AND ") } : {}) });
        out.push(...rows2.map(normNYCProg));
      }
    } else if (st === "DE") {
      const conds = [];
      if (args.name) conds.push(`upper(resource_name) like '%${esc(up(args.name))}%'`);
      if (args.city) conds.push(`upper(site_city) = '${esc(up(args.city))}'`);
      if (args.zip) conds.push(`site_zip_code = '${esc(args.zip)}'`);
      const rows = await soda(DS.deProv, { $limit: limit, $order: "resource_name", ...(conds.length ? { $where: conds.join(" AND ") } : {}) });
      out.push(...rows.map(normDE));
    }
  }
  const seen = new Set();
  return out.filter((p) => (seen.has(p.fleet_ref) ? false : (seen.add(p.fleet_ref), true))).slice(0, limit);
}
function wrfRow(p, verdictInfo) {
  return {
    roster_id: null,
    entity: {
      kind: "facility",
      fleet_ref: p.fleet_ref,
      display_name: p.name,
      jurisdiction: p.state,
      attributes: {
        provider_id: p.id, license_type: p.license_type, license_type_code: p.license_type_code,
        license_status: p.license_status, verdict: verdictInfo ? verdictInfo.verdict : null,
        capacity_total: p.capacity_total, city: p.city, zip: p.zip,
        license_expiry: p.license_expiry, source_dataset: p.source_dataset,
      },
    },
    watch: { events: WRF_EVENTS.slice(), channels: ["webhook", "email"] },
  };
}
function median(nums) {
  if (!nums.length) return null;
  const s = nums.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const TOOLS = {
  search_providers: {
    title: "Search Childcare Providers",
    description: "Which licensed childcare providers are in this area? Searches licensed providers in the covered states (New York including NYC, and Delaware) by state, city, name fragment, or zip code, and returns compact records with license status, capacity, each provider's fleet_ref, and a ready WRF roster row. Call first to find a center or build a market list.",
    example: 'search_providers with {"state":"NY","name":"Little Rascals"}',
    inputSchema: { type: "object", properties: { state: { description: "Coverage state to search: \"NY\" (New York, including NYC programs) or \"DE\" (Delaware). Omit to search both.", type: "string", enum: ["NY", "DE"] }, city: { description: "City name fragment, matched case-insensitively (for example \"Buffalo\" or \"Wilmington\").", type: "string" }, name: { description: "Provider name fragment, matched case-insensitively (for example \"Little Rascals\").", type: "string" }, zip: { description: "5-digit ZIP code to search within.", type: "string" }, limit: { description: "Maximum number of providers to return.", type: "number" } }, required: [] },
    outputSchema: envelopeSchema({ verdict: { type: "string" }, count: { type: "number" }, providers: { type: "array" } }, ["verdict", "count"]),
    annotations: READ_ONLY,
    async run(args, data) {
      const list = await searchProvidersRaw(args);
      const providers = list.map((p) => ({ id: p.id, fleet_ref: p.fleet_ref, name: p.name, state: p.state, city: p.city, zip: p.zip, license_status: p.license_status, license_type: p.license_type, license_type_code: p.license_type_code, capacity_total: p.capacity_total, ages_served: p.ages_served, source_dataset: p.source_dataset, wrf_row: wrfRow(p, null) }));
      return dataResult({ verdict: list.length ? `${list.length} licensed provider(s) matched in coverage (NY, DE).` : "NOT FOUND: no provider matched in coverage (NY, DE). Other states are not covered yet, see the coverage tool.", count: list.length, providers }, data);
    },
  },
  provider_detail: {
    title: "Provider Detail and License Verdict",
    description: "Is this childcare provider licensed and in good standing? Pass a provider_id from search_providers (for example NY:17425, NY:DC40087, DE:27399), a fleet_ref, or name plus city, and get the full record with a verdict: LICENSED, LICENSE ISSUES, or NOT FOUND — license status, license type, capacity, ages served, expiry, and an inspection or complaint summary.",
    example: 'provider_detail with {"provider_id":"NY:17425"}',
    inputSchema: { type: "object", properties: { provider_id: { description: "Provider id from search_providers, in the form STATE:ID (for example \"NY:17425\", \"NY:DC40087\", \"DE:27399\"); a fleet_ref such as \"childcare:NY:17425\" also works.", type: "string" }, name: { description: "Provider name, used with city when provider_id is not given.", type: "string" }, city: { description: "City name, used with name when provider_id is not given.", type: "string" }, state: { description: "State code (\"NY\" or \"DE\") to narrow a name lookup when provider_id is not given.", type: "string" } }, required: [] },
    outputSchema: envelopeSchema({ verdict: { type: "string" }, provider: { type: "object" } }, ["verdict"]),
    annotations: READ_ONLY,
    async run(args, data) {
      let found = null;
      if (args.provider_id) found = await resolveProvider(args.provider_id);
      else if (args.name) found = await findByNameCity(args);
      else return toolError("Pass provider_id (from search_providers) or name plus city.");
      if (!found) return dataResult({ verdict: `NOT FOUND: no provider matching ${args.provider_id || args.name} in coverage (NY, DE), as of ${todayPT()}.`, provider: null }, data);
      const p = found.provider;
      let summary = null;
      if (found.complaints) summary = { complaint_reviews: found.complaints.length, substantiated_total: found.complaints.filter((c) => c.investigation_result === "Substantiated").length, most_recent_review: found.complaints.length ? d10(found.complaints[0].investigation_completed) : null };
      if (found.history) summary = { inspection_rows_deduped: found.history.length, most_recent_inspection: found.history.length ? d10(found.history[0].inspectiondate) : null, critical_or_hazard_on_latest: found.history.length ? found.history.filter((r) => (r.inspectiondate || "").slice(0, 10) === (found.history[0].inspectiondate || "").slice(0, 10) && (r.violationcategory === "CRITICAL" || r.violationcategory === "PUBLIC HEALTH HAZARD")).length : 0 };
      return dataResult({ verdict: `${found.verdictInfo.verdict}: ${p.name} (${p.city || ""}, ${p.state}), as of ${todayPT()}. ${found.verdictInfo.reason}`, provider: p, inspection_summary: summary, fleet_ref: p.fleet_ref, wrf_row: wrfRow(p, found.verdictInfo) }, data);
    },
  },
  inspection_history: {
    title: "Inspection and Complaint History",
    description: "What have inspectors found at this provider over time? Returns the dated inspection or complaint history, most recent first, in plain words taken from the dataset's own text — NYC DOHMH violation categories and regulation summaries, or Delaware OCCL complaint results and investigation conclusions — ending in a trend verdict. Pass provider_id from search_providers or a fleet_ref.",
    example: 'inspection_history with {"provider_id":"DE:27399"}',
    inputSchema: { type: "object", properties: { provider_id: { description: "Provider id from search_providers (for example \"NY:17425\" or \"DE:27399\"), or a fleet_ref such as \"childcare:NY:17425\".", type: "string" }, name: { description: "Provider name, used with city when provider_id is not given.", type: "string" }, city: { description: "City name, used with name when provider_id is not given.", type: "string" }, state: { description: "State code (\"NY\" or \"DE\") to narrow a name lookup when provider_id is not given.", type: "string" } }, required: [] },
    outputSchema: envelopeSchema({ verdict: { type: "string" }, events: { type: "array" } }, ["verdict"]),
    annotations: READ_ONLY,
    async run(args, data) {
      let found = null;
      if (args.provider_id) found = await resolveProvider(args.provider_id);
      else if (args.name) found = await findByNameCity(args);
      else return toolError("Pass provider_id (from search_providers) or name plus city.");
      if (!found) return dataResult({ verdict: `NOT FOUND: no provider matching ${args.provider_id || args.name} in coverage (NY, DE), as of ${todayPT()}.`, events: [] }, data);
      const p = found.provider;
      if (found.complaints) {
        const events = found.complaints.map((c) => ({ date: d10(c.investigation_completed), type: c.investigation_type, result: c.investigation_result, summary: (c.investigation_conclusion || "").slice(0, 600), summary_source: "Delaware OCCL investigation_conclusion text, truncated at 600 characters, not rewritten" }));
        const sub = found.complaints.filter((c) => c.investigation_result === "Substantiated").length;
        return dataResult({ verdict: `${p.name}: ${events.length} Delaware OCCL complaint review(s), ${sub} Substantiated. Most recent completed ${events.length ? events[0].date : "none"}. Trend: ${sub ? "substantiated findings on record, see provider_detail for the license verdict" : "no substantiated findings in this dataset"}.`, provider_id: p.id, fleet_ref: p.fleet_ref, wrf_row: wrfRow(p, found.verdictInfo), events }, data);
      }
      if (found.history) {
        const events = found.history.map((r) => ({ date: d10(r.inspectiondate), category: r.violationcategory || null, summary: r.regulationsummary || r.inspectionsummaryresult || null, health_code_subsection: r.healthcodesubsection || null, violation_status: r.violationstatus || null, summary_source: "NYC DOHMH dataset text (regulationsummary), not rewritten" }));
        const crit = found.history.filter((r) => r.violationcategory === "CRITICAL" || r.violationcategory === "PUBLIC HEALTH HAZARD").length;
        return dataResult({ verdict: `${p.name}: ${events.length} deduped NYC DOHMH inspection record(s), most recent ${events.length ? events[0].date : "none"}, ${crit} CRITICAL or PUBLIC HEALTH HAZARD record(s) across the file. Note: this NYC file is a historical extract, see coverage for its update stamp.`, provider_id: p.id, fleet_ref: p.fleet_ref, wrf_row: wrfRow(p, found.verdictInfo), events }, data);
      }
      return dataResult({ verdict: `${p.name}: no inspection dataset is published for NY OCFS programs in open data. OCFS inspection detail lives on the state portal, which this server does not scrape; it is a v2 source. The license record itself is in provider_detail.`, provider_id: p.id, fleet_ref: p.fleet_ref, wrf_row: wrfRow(p, found.verdictInfo), events: [], note: "Portal-only source, named honestly, never scraped." }, data);
    },
  },
  market_benchmark: {
    title: "Market Benchmark",
    description: "How does this childcare market look, and where does one provider sit in it? Benchmarks a market by state plus city or zip: center count, median and average capacity, and the share of providers with recent violations or substantiated complaints where the state publishes them. With a provider_id, the call also places that provider against the market. Built for operators sizing a market or checking their own position.",
    example: 'market_benchmark with {"state":"DE","city":"Wilmington","provider_id":"DE:27399"}',
    inputSchema: { type: "object", properties: { state: { description: "State to benchmark (required): \"NY\" or \"DE\".", type: "string", enum: ["NY", "DE"] }, city: { description: "City to benchmark; pass city or zip (one of the two is required).", type: "string" }, zip: { description: "5-digit ZIP code to benchmark; pass city or zip (one of the two is required). A New York ZIP uses the NYC DOHMH program file.", type: "string" }, provider_id: { description: "Optional provider id (for example \"DE:27399\"); when given, the result also places that provider against the market.", type: "string" } }, required: ["state"] },
    outputSchema: envelopeSchema({ verdict: { type: "string" }, market: { type: "object" } }, ["verdict", "market"]),
    annotations: READ_ONLY,
    async run(args, data) {
      if (!args.city && !args.zip) return toolError("Pass a city or a zip to benchmark.");
      const st = String(args.state).toUpperCase();
      let market = null;
      if (st === "DE") {
        const conds = [];
        if (args.city) conds.push(`upper(site_city) = '${esc(up(args.city))}'`);
        if (args.zip) conds.push(`site_zip_code = '${esc(args.zip)}'`);
        const rows = await soda(DS.deProv, { $limit: 1000, ...(conds.length ? { $where: conds.join(" AND ") } : {}) });
        const caps = rows.map((r) => intOrNull(r.capacity)).filter((n) => n !== null);
        const ids = rows.map((r) => r.resource_id);
        let withSub = 0;
        for (let i = 0; i < ids.length; i += 100) {
          const chunk = ids.slice(i, i + 100).map((x) => `'${esc(x)}'`).join(",");
          if (!chunk) continue;
          const g = await soda(DS.deComp, { $select: "resource_id,count(*)", $group: "resource_id", $where: `investigation_result = 'Substantiated' AND resource_id in(${chunk})`, $limit: 5000 });
          withSub += g.length;
        }
        market = { state: "DE", city: args.city || null, zip: args.zip || null, center_count: rows.length, median_capacity: median(caps), average_capacity: caps.length ? Math.round((caps.reduce((a, b) => a + b, 0) / caps.length) * 10) / 10 : null, providers_with_substantiated_complaints: withSub, pct_with_substantiated_complaints: rows.length ? Math.round((withSub / rows.length) * 1000) / 10 : null, violation_measure: "Share of providers with at least one Substantiated Delaware OCCL complaint review (all years in the file)." };
      } else if (st === "NY" && args.zip) {
        const rows = await soda(DS.nycProg, { zipcode: String(args.zip), $limit: 1000 });
        if (rows.length) {
          const caps = rows.map((r) => intOrNull(r.capacity)).filter((n) => n !== null);
          const g = await soda(DS.nycInsp, { $select: "permitnumber,count(*)", $group: "permitnumber", $where: `zipcode = '${esc(args.zip)}' AND violationcategory in('CRITICAL','PUBLIC HEALTH HAZARD')`, $limit: 5000 });
          market = { state: "NY", city: "New York City", zip: args.zip, center_count: rows.length, median_capacity: median(caps), average_capacity: caps.length ? Math.round((caps.reduce((a, b) => a + b, 0) / caps.length) * 10) / 10 : null, providers_with_critical_or_hazard_violations: g.length, pct_with_critical_or_hazard_violations: rows.length ? Math.round((g.length / rows.length) * 1000) / 10 : null, violation_measure: "Share of active NYC programs in this zip with at least one CRITICAL or PUBLIC HEALTH HAZARD record in the NYC DOHMH historical inspections file." };
        }
      }
      if (!market) {
        const conds = [];
        if (args.city) conds.push(`upper(city) = '${esc(up(args.city))}'`);
        if (args.zip) conds.push(`zip_code = '${esc(args.zip)}'`);
        const rows = await soda(DS.ny, { $limit: 1000, ...(conds.length ? { $where: conds.join(" AND ") } : {}) });
        const caps = rows.map((r) => intOrNull(r.total_capacity)).filter((n) => n !== null);
        market = { state: "NY", city: args.city || null, zip: args.zip || null, center_count: rows.length, median_capacity: median(caps), average_capacity: caps.length ? Math.round((caps.reduce((a, b) => a + b, 0) / caps.length) * 10) / 10 : null, providers_with_recent_violations: null, pct_with_recent_violations: null, violation_measure: "NY OCFS publishes no inspection dataset in open data, so no violation share is computed for state-licensed programs outside NYC. NYC zips use the DOHMH file instead." };
      }
      let placement = null;
      if (args.provider_id) {
        const f = await resolveProvider(args.provider_id);
        if (f) placement = { provider_id: f.provider.id, fleet_ref: f.provider.fleet_ref, name: f.provider.name, verdict: f.verdictInfo.verdict, capacity_total: f.provider.capacity_total, capacity_vs_median: (f.provider.capacity_total !== null && market.median_capacity !== null) ? f.provider.capacity_total - market.median_capacity : null, wrf_row: wrfRow(f.provider, f.verdictInfo) };
      }
      return dataResult({ verdict: `${market.center_count} centers in ${market.city || market.zip} (${market.state}): median capacity ${market.median_capacity}, average ${market.average_capacity}${market.pct_with_substantiated_complaints !== null && market.pct_with_substantiated_complaints !== undefined ? `, ${market.pct_with_substantiated_complaints}% have a Substantiated complaint review` : ""}${market.pct_with_critical_or_hazard_violations ? `, ${market.pct_with_critical_or_hazard_violations}% have a CRITICAL or PUBLIC HEALTH HAZARD record` : ""}.${placement ? ` Placement: ${placement.name} is ${placement.verdict} with capacity ${placement.capacity_total} vs market median ${market.median_capacity}.` : ""}`, market, placement }, data);
    },
  },
  coverage: {
    title: "Coverage",
    description: "What does this server cover, and how fresh is it? Reports the covered states and each dataset with its id, row count, and freshness stamp. Call before relying on a search.",
    example: 'coverage with {}',
    inputSchema: { type: "object", properties: {} },
    outputSchema: envelopeSchema({ verdict: { type: "string" }, coverage: { type: "object" } }, ["verdict", "coverage"]),
    annotations: READ_ONLY,
    async run(args, data) {
      const c = data.coverage;
      return dataResult({ verdict: `Coverage: NY and DE, with ${c.total_providers} provider records across ${c.datasets.length} live Socrata datasets, as of ${c.probed_at}.`, coverage: { states: ["NY", "DE"], datasets: c.datasets, total_providers: c.total_providers, probed_at: c.probed_at, wrf_capabilities: WRF_EVENTS } }, data);
    },
  },
  add_to_roster: {
    title: "Add to Watchlist Roster (WRF)",
    description: "Start watching this childcare provider for changes. Validates one fleet_ref against this server's own data and returns its canonical Watchlist Roster Format (WRF v1) row, ready to store in a roster and re-check with check_roster. Childcare refs look like childcare:NY:17425 or childcare:DE:27399. A ref owned by a sibling server returns a clean error naming the right server.",
    example: 'add_to_roster with {"fleet_ref":"childcare:NY:17425"}',
    inputSchema: { type: "object", properties: { fleet_ref: { description: "The provider's fleet_ref, for example \"childcare:NY:17425\" or \"childcare:DE:27399\". A ref owned by a sibling server returns an error naming the right server.", type: "string" } }, required: ["fleet_ref"] },
    outputSchema: envelopeSchema({ verdict: { type: "string" }, wrf_row: { type: "object" } }, ["verdict"]),
    annotations: READ_ONLY,
    async run(args, data) {
      const ref = String(args.fleet_ref || "").trim();
      if (ref.startsWith("license-roster:")) return toolError(`That fleet_ref belongs to the license-roster MCP server (app.classactionhero/license-roster), not childcare. Call add_to_roster on the license-roster server for ${ref}.`);
      if (ref.startsWith("restaurant-risk:")) return toolError(`That fleet_ref belongs to the restaurant-risk MCP server (app.classactionhero/restaurant-risk), not childcare. Call add_to_roster on the restaurant-risk server for ${ref}.`);
      if (!ref.startsWith("childcare:")) return toolError(`Unrecognized fleet_ref ${ref}. Childcare refs look like childcare:NY:17425 or childcare:DE:27399.`);
      const found = await resolveProvider(ref);
      if (!found) return toolError(`No childcare facility matches ${ref} in coverage (NY, DE). Run search_providers first to get a valid fleet_ref.`);
      return dataResult({ verdict: `${found.verdictInfo.verdict}: ${found.provider.name} validated against live state data, as of ${todayPT()}. WRF row ready to store.`, wrf_row: wrfRow(found.provider, found.verdictInfo) }, data);
    },
  },
  check_roster: {
    title: "Check a Watchlist Roster (WRF)",
    description: "Has anything on my childcare watch roster changed? Pass an array of WRF rows or fleet_ref strings and get one verdict table back: summary counts first, then per row fleet_ref, display_name, verdict, as_of, and source. Rows owned by sibling servers report FOREIGN_REF with the owning server named and are never dropped, so one roster file can be checked across the fleet. Use it for providers already on a roster; to find new providers use search_providers, and for one provider's full record use provider_detail.",
    example: 'check_roster with {"roster":["childcare:NY:17425","restaurant-risk:NYC:40362758"]}',
    inputSchema: { type: "object", properties: { roster: { description: "Array of WRF roster rows (objects) or plain fleet_ref strings, for example [\"childcare:NY:17425\", \"restaurant-risk:NYC:40362758\"]. Rows owned by sibling servers report FOREIGN_REF and are never dropped.", type: "array", items: { type: ["string", "object"] } } }, required: ["roster"] },
    outputSchema: envelopeSchema({ verdict: { type: "string" }, summary: { type: "object" }, rows: { type: "array" } }, ["verdict", "summary", "rows"]),
    annotations: READ_ONLY,
    async run(args, data) {
      const items = Array.isArray(args.roster) ? args.roster : [];
      if (!items.length) return toolError("Pass a non-empty roster array of WRF rows or fleet_ref strings.");
      const rows = [];
      const summary = { total: items.length, licensed: 0, license_issues: 0, not_found: 0, foreign_ref: 0 };
      for (const item of items) {
        const ref = typeof item === "string" ? item : (item && item.entity && item.entity.fleet_ref) || (item && item.fleet_ref) || "";
        const asOf = todayPT();
        if (ref.startsWith("license-roster:")) { summary.foreign_ref += 1; rows.push({ fleet_ref: ref, display_name: null, verdict: "FOREIGN_REF", as_of: asOf, source: "Owned by the license-roster MCP server (app.classactionhero/license-roster). Check it there." }); continue; }
        if (ref.startsWith("restaurant-risk:")) { summary.foreign_ref += 1; rows.push({ fleet_ref: ref, display_name: null, verdict: "FOREIGN_REF", as_of: asOf, source: "Owned by the restaurant-risk MCP server (app.classactionhero/restaurant-risk). Check it there." }); continue; }
        if (!ref.startsWith("childcare:")) { summary.not_found += 1; rows.push({ fleet_ref: ref || null, display_name: null, verdict: "NOT FOUND", as_of: asOf, source: SODA_SOURCE }); continue; }
        const found = await resolveProvider(ref);
        if (!found) { summary.not_found += 1; rows.push({ fleet_ref: ref, display_name: null, verdict: "NOT FOUND", as_of: asOf, source: SODA_SOURCE }); continue; }
        const v = found.verdictInfo.verdict;
        if (v === "LICENSED") summary.licensed += 1; else if (v === "LICENSE ISSUES") summary.license_issues += 1; else summary.not_found += 1;
        rows.push({ fleet_ref: ref, display_name: found.provider.name, verdict: v, as_of: asOf, source: SODA_SOURCE });
      }
      return dataResult({ verdict: `Roster check: ${summary.total} row(s): ${summary.licensed} LICENSED, ${summary.license_issues} LICENSE ISSUES, ${summary.not_found} NOT FOUND, ${summary.foreign_ref} FOREIGN_REF (owned by sibling servers, named per row).`, summary, rows }, data);
    },
  },
};
