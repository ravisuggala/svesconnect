// Direct answers for the Search page and the AI assistant (both use this, so they agree).
// Every figure is read from the database and worked out here by code, with the same rules as the dashboard and the pages.
// What a person may see is decided here from their scope, never by the wording of the question or by AI:
//  - public: published (HOD-approved) copies only, public answers only, never any cost, vendor, warranty or service detail;
//  - signed in: the working copy (like the dashboard) of their own lab / department / college only (central admin: all).
const pool = require("../../db/pool");
const groq = require("../../core/groq");
const { familyOf, RULES } = require("../../core/families");
const { nameKey, conditionOf, costOf, PUBLIC_SECTIONS, publicKey } = require("../../core/equipment");
const { unitPrice, needsCostCheck } = require("../../core/money");
const { buildSpec, findTemplate, isVisible } = require("../labs/formSpec");
const { parse } = require("./question");

const num = (v) => Number(v) || 0;
const rupees = (v) => `₹${Math.round(num(v)).toLocaleString("en-IN")}`;
const plural = (n, w, many) => `${Number(n).toLocaleString("en-IN")} ${n === 1 ? w : many || (w.endsWith("y") ? `${w.slice(0, -1)}ies` : `${w}s`)}`;
const sum = (list, f) => list.reduce((t, x) => t + num(f(x)), 0);
const C = (key, label, extra = {}) => ({ key, label, ...extra });
const N = (key, label) => C(key, label, { num: true });
const M = (key, label, extra = {}) => C(key, label, { money: true, ...extra });
const MAX_ROWS = 100;
const table = (columns, rows, { title = "", total = false } = {}) => {
  const totals = total ? Object.fromEntries(columns.filter((c) => (c.num || c.money) && !c.noTotal).map((c) => [c.key, sum(rows, (r) => r[c.key])])) : null;
  return { title, columns, rows: rows.slice(0, MAX_ROWS), totals, more: Math.max(0, rows.length - MAX_ROWS) };
};
function groupBy(list, keyOf, start, add) {
  const m = new Map();
  for (const x of list) { const k = keyOf(x); if (!m.has(k)) m.set(k, start(x)); add(m.get(k), x); }
  return [...m.values()];
}

// ---------- facts ----------
const labName = (name) => (/\blab(oratory)?\s*$/i.test(name) ? name.trim() : `${name} lab`);
const place = (l) => [l.building, l.floor && `Floor ${l.floor}`, l.room && `Room ${l.room}`].filter(Boolean).join(", ");

async function loadContext(pub) {
  const [colleges] = await pool.query("SELECT id, code, name FROM colleges WHERE is_central = 0 ORDER BY sort_order, id");
  const [labs] = await pool.query(
    `SELECT l.id, l.college_id, l.department, l.name, l.building, l.floor, l.room, c.code, c.name AS college_name,
            ${pub ? "COALESCE(NULLIF(l.contact_name, ''), u.name)" : "u.name"} AS incharge, ${pub ? "NULL" : "u.email"} AS incharge_email
       FROM labs l JOIN colleges c ON c.id = l.college_id LEFT JOIN users u ON u.id = l.incharge_user_id
      ${pub ? "WHERE EXISTS (SELECT 1 FROM equipment e WHERE e.lab_id = l.id AND e.pub_data IS NOT NULL)" : ""}
      ORDER BY c.sort_order, l.department, l.name`);
  const [hodDepts] = pub ? [[]] : await pool.query("SELECT DISTINCT department FROM users WHERE role = 'hod' AND department IS NOT NULL");
  const departments = [...new Set([...labs.map((l) => l.department), ...hodDepts.map((h) => h.department)].filter(Boolean))];
  return { colleges, labs, departments };
}

const inScope = (scope, x) => scope.mode === "public" || scope.mode === "all" || (x.college_id === scope.collegeId && (!scope.labId || (x.lab_id ?? x.id) === scope.labId) && (!scope.department || x.department === scope.department));

/** The record as the viewer may see it: for the public only the allowed answers of the approved copy. */
function visibleData(templateKey, data, pub) {
  if (!pub) return data;
  const spec = buildSpec(templateKey);
  const shown = new Set(["name", ...spec.sections.filter((s) => PUBLIC_SECTIONS.includes(s.key)).flatMap((s) => s.fields.filter((f) => publicKey(f.key) && isVisible(f, data)).map((f) => f.key))]);
  return Object.fromEntries(Object.entries(data).filter(([k]) => shown.has(k)));
}

async function loadRecords(scope, context) {
  const pub = scope.mode === "public";
  const [rows] = await pool.query(
    `SELECT e.id, e.name, e.template_key, e.status, ${pub ? "e.pub_data" : "e.data"} AS data, (e.pub_data IS NOT NULL) AS published, e.lab_id, l.college_id, l.department
       FROM equipment e JOIN labs l ON l.id = e.lab_id ${pub ? "WHERE e.pub_data IS NOT NULL" : ""}`);
  const labs = new Map(context.labs.map((l) => [l.id, l]));
  return rows.filter((r) => labs.has(r.lab_id) && inScope(scope, r)).map((r) => {
    const raw = r.data ? JSON.parse(r.data) : {};
    const lab = labs.get(r.lab_id);
    const units = Math.max(1, Math.floor(num(raw.quantity) || 1));
    const name = (pub && raw.name) || r.name;
    const key = nameKey(name);
    const fam = familyOf(key, r.template_key);
    const shownData = visibleData(r.template_key, raw, pub);
    return { id: r.id, name, key, templateKey: r.template_key, type: findTemplate(r.template_key)?.label || "Other", status: r.status, published: !!r.published,
      labId: lab.id, lab: lab.name, department: lab.department, collegeId: lab.college_id, code: lab.code, college: lab.college_name, incharge: lab.incharge || "",
      // older records keep the location and a contact person on the equipment itself
      location: place(lab) || place(shownData) || String(shownData.location_facility || ""), contact: String(shownData.contact_name || ""),
      units, ...conditionOf(raw, units), fam: fam?.key || null, famName: fam?.label || null, subtype: fam?.subtype || null,
      data: shownData, cost: pub ? 0 : costOf(raw), price: pub ? null : unitPrice(raw) };
  }).sort((a, b) => a.code.localeCompare(b.code) || a.department.localeCompare(b.department) || a.lab.localeCompare(b.lab) || a.name.localeCompare(b.name));
}

// ---------- links ----------
const lc = (code) => code.toLowerCase();
const eqUrl = (r, scope) => (scope.mode === "public" ? `/explore/equipment/${r.id}` : `/c/${lc(r.code)}/equipment/${r.id}`);
const labUrl = (l, scope) => (scope.mode === "public" ? `/explore/lab/${l.id}` : `/c/${lc(l.code)}/lab-details/${l.id}`);
const deptUrl = (code, dept, scope) => (scope.mode === "public" ? `/explore/c/${lc(code)}/d/${encodeURIComponent(dept)}` : scope.labId ? null : `/c/${lc(code)}/lab-details?dept=${encodeURIComponent(dept)}`);
const mayOpenDashboard = (scope) => ["admin", "chairman", "college_admin", "principal", "hod"].includes(scope.role);

// ---------- which equipment is meant ----------
const one = (w) => (w.length > 4 && /(ches|shes|sses|xes)$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w);
const words = (v) => nameKey(v).split(" ").filter(Boolean).map(one);
const phrase = (v) => words(v).join(" ");
// Everyday words that mean a whole kind of equipment. Anything else is matched against the names staff typed.
const KINDS = new Map(Object.entries({
  computer: ["computers"], pc: ["computers"], pcs: ["computers"], "computer system": ["computers"], "computing system": ["computers"], desktop: ["computers", "Desktops"], "desktop computer": ["computers", "Desktops"], laptop: ["computers", "Laptops"],
  projector: ["projectors"], "lcd projector": ["projectors"], "projector screen": ["projector-screens"], server: ["servers"], switch: ["network-switches"], "network switch": ["network-switches"], "networking switch": ["network-switches"],
  printer: ["printers"], "3d printer": ["3d-printers"], camera: ["cameras"], microscope: ["microscopes"], ups: ["ups"], wifi: ["wifi-access-points"], "wi fi": ["wifi-access-points"], "access point": ["wifi-access-points"], "wifi access point": ["wifi-access-points"],
  articulator: ["articulators"], oscilloscope: ["oscilloscopes"], multimeter: ["multimeters"], "function generator": ["signal-generators"], "development board": ["development-boards"], mobile: ["mobile-devices"], tablet: ["mobile-devices"],
}));
for (const r of RULES) if (!KINDS.has(phrase(r.label))) KINDS.set(phrase(r.label), [r.key]);

const covers = (hay, wanted) => wanted.every((w) => hay.some((h) => h === w || (w.length >= 4 && h.startsWith(w))));
function specText(r) {
  return Object.entries(r.data).filter(([k]) => ["description", "key_features", "detailed_specifications", "spec_rows", "applications", "courses_using", "research_projects"].includes(k))
    .map(([, v]) => (Array.isArray(v) ? v.map((x) => (typeof x === "object" ? `${x.k} ${x.v}` : x)).join(" ") : v)).join(" ");
}

/** { list, label, how: 'kind' | 'name' | 'mention' } or null when nothing is that. */
function matchEquipment(subject, records) {
  const wanted = words(subject);
  if (!wanted.length) return null;
  const said = wanted.join(" ");
  const kind = KINDS.get(said);
  if (kind) {
    const list = records.filter((r) => r.fam === kind[0] && (!kind[1] || r.subtype === kind[1]));
    if (list.length) return { list, label: kind[1] || list[0].famName, how: "kind" };
  }
  const exact = records.filter((r) => phrase(r.key) === said);
  const named = records.filter((r) => covers(words(`${r.name} ${r.data.variant || ""} ${r.data.manufacturer || ""} ${r.data.model || ""}`), wanted));
  const list = exact.length && !named.some((r) => !exact.includes(r)) ? exact : named;
  if (list.length) return { list, label: new Set(list.map((r) => phrase(r.key))).size === 1 ? list[0].name : `“${subject}”`, how: "name" };
  if (kind) return null; // a whole kind that is not there: do not offer look-alikes that only mention the word
  const mentions = records.filter((r) => covers(words(specText(r)), wanted));
  return mentions.length ? { list: mentions, label: `“${subject}”`, how: "mention" } : null;
}

// ---------- one equipment's recorded details ----------
/** { main, more }: the feature/value table (with make and model) is the main one; other recorded details follow, without exact repeats. */
function specParts(r) {
  const d = r.data, main = [], more = [], seen = new Set();
  const add = (to, k, v) => {
    const t = Array.isArray(v) ? v.join(", ") : String(v ?? "").trim();
    const key = `${nameKey(k)}|${nameKey(t)}`;
    if (t && !seen.has(key)) { seen.add(key); to.push([k, t.slice(0, 600)]); }
  };
  const table_ = (Array.isArray(d.spec_rows) ? d.spec_rows : []).filter((x) => x.k && x.v);
  const inTable = new Set(table_.map((x) => nameKey(x.k)));
  add(main, "Make / brand", d.manufacturer);
  if (!inTable.has("model")) add(main, "Model", d.model);
  add(main, "Configuration", d.variant);
  for (const x of table_) add(main, x.k, x.v);
  const rest = table_.length ? more : main;
  const lines = (v) => String(v || "").split(/\n+/).map((x) => x.replace(/^[\s•*-]+/, "").trim()).filter(Boolean);
  for (const key of ["key_features", "detailed_specifications"]) for (const line of lines(d[key])) { const m = /^([^:]{2,40}):\s+(.+)$/.exec(line); add(rest, m ? m[1] : key === "key_features" ? "Feature" : "Specification", m ? m[2] : line); }
  const template = buildSpec(r.templateKey).sections.find((s) => s.key === "template");
  if (template) for (const f of template.fields) if (f.unit !== "₹" && publicKey(f.key)) { const v = d[f.key]; add(rest, f.label, Array.isArray(v) ? v.map((x) => (typeof x === "object" ? `${x.k}: ${x.v}` : x)) : v); }
  return { main: main.slice(0, 30), more: more.slice(0, 40) };
}
const unitsLine = (r) => `${plural(r.units, "unit")}${r.unknown ? "" : `, ${r.working} working`}${r.repair ? `, ${r.repair} need repair` : ""}${r.notInUse ? `, ${r.notInUse} not in use` : ""}`;
function card(r, scope, q) {
  const specs = specParts(r);
  const rows = [];
  if (r.data.description) rows.push(["Used for", String(r.data.description).slice(0, 600)]);
  if (scope.mode !== "public" && q.purchase) {
    const d = r.data;
    for (const [k, v] of [["Year bought", d.year_bought], ["Warranty", d.warranty_years ? `${d.warranty_years} years` : ""], ["Bought from", d.vendor_name], ["Funding source", d.funding_source], ["Invoice number", d.invoice_no], ["AMC company", d.amc_provider], ["AMC valid until", d.amc_end]]) rows.push([k, v ? String(v) : "Not entered"]);
  }
  return {
    title: r.data.variant ? `${r.name} (${r.data.variant})` : r.name,
    where: `${labName(r.lab)}, ${r.department}, ${r.code}${r.location ? `, ${r.location}` : ""}`,
    status: `${unitsLine(r)}${scope.mode !== "public" && !(r.published && r.status === "approved") ? " · not yet approved by the HOD" : ""}`,
    rows: [...rows, ...specs.main],
    more: specs.more,
    note: specs.main.length || specs.more.length ? "" : "No specifications have been entered for this equipment.",
    link: { label: "View full details", to: eqUrl(r, scope) },
  };
}
// A College column belongs in every list that is not limited to one college (a person of one college never needs it).
const acrossColleges = (scope, at) => scope.mode !== "college" && at.codes.length !== 1 && at.labs.length !== 1;
const entryColumns = (scope, at, extra = []) => [C("name", "Equipment", { link: true }), ...(acrossColleges(scope, at) ? [C("code", "College")] : []), C("lab", "Lab"), C("department", "Department"), N("units", "Units"), ...extra];
const entryRow = (r, scope) => ({ name: r.name, lab: r.lab, department: r.department, code: r.code, units: r.units, working: r.working, repair: r.repair, notInUse: r.notInUse, location: r.location, to: eqUrl(r, scope) });

// ---------- where we are looking ----------
/** Narrows the viewer's records to what the question names, and says so; refuses anything outside the viewer's access. */
function narrow(q, scope, context, records) {
  const outside = (what) => ({ refuse: { type: "denied", title: "Outside what you can see", summary: `You can see only ${scope.label}. ${what}`, notes: ["For published information from elsewhere, choose “All published”."] } });
  const named = context.colleges.filter((c) => q.colleges.includes(c.code));
  if (scope.mode === "college" && named.length && !named.some((c) => c.id === scope.collegeId)) return outside(`${named.map((c) => c.name).join(", ")} is not part of it.`);
  if (scope.department && q.department && q.department !== scope.department) return outside(`The ${q.department} department is not part of it.`);
  const namedLabs = context.labs.filter((l) => q.labIds.includes(l.id));
  const labs = namedLabs.filter((l) => inScope(scope, l));
  if (namedLabs.length && !labs.length) return outside(`${labName(namedLabs[0].name)} is not part of it.`);

  let list = records;
  const parts = [], notes = [];
  const codes = named.map((c) => c.code).filter((code) => scope.mode !== "college" || context.colleges.find((c) => c.code === code)?.id === scope.collegeId);
  if (codes.length) list = list.filter((r) => codes.includes(r.code));
  if (q.department) list = list.filter((r) => r.department === q.department);
  if (labs.length) list = list.filter((r) => labs.some((l) => l.id === r.labId));

  const own = scope.mode === "college" ? context.colleges.find((c) => c.id === scope.collegeId)?.code : null;
  if (labs.length === 1) parts.push(labName(labs[0].name), labs[0].department, labs[0].code);
  else {
    if (labs.length) parts.push(`${labs[0].name} labs`);
    const dept = q.department || scope.department;
    if (scope.labId) { const mine = context.labs.find((l) => l.id === scope.labId); parts.push(mine ? `${labName(mine.name)} (your lab)` : "your lab"); }
    else if (dept && dept !== "__none__") parts.push(`${dept} department`);
    if (codes.length) parts.push(codes.join(", ")); else if (own) parts.push(own);
    if (!parts.length) parts.push(scope.mode === "public" ? "all published SVES labs" : "all SVES colleges");
  }
  if (!labs.length && !q.department && (scope.labId || scope.department) && (codes.length || /\b(college|university|whole|entire|overall)\b/i.test(q.original)))
    notes.push(`You can see only ${scope.labId ? "your own lab" : `the ${scope.department} department`}, so this is not the figure for the whole college.`);
  if (scope.labId && q.department) notes.push("You can see only your own lab, so this is not the figure for the whole department.");
  return { list, labs, codes: codes.length ? codes : own ? [own] : [], department: q.department || scope.department || null, where: parts.join(", "), notes };
}

const nothingKnown = (what, at) => ({ type: "unknown", title: "I do not have that information", summary: `Nothing about ${what} is recorded in ${at}.` });
const noRecords = (at) => ({ type: "unknown", title: "No records yet", summary: `There are no equipment records in ${at}.` });

// ---------- the answers ----------
function costAnswer(q, scope, at, list, label) {
  const priced = list.filter((r) => r.price);
  const total = sum(list, (r) => r.cost);
  const what = label || "all equipment";
  const out = { type: "cost", title: `${label ? `Cost of ${label}` : "Total cost of all equipment"} · ${at.where}`, tables: [], notes: [...at.notes], links: [] };
  out.summary = priced.length ? `${rupees(total)} for ${plural(priced.length, "entry")} with a cost entered (${plural(sum(priced, (r) => r.units), "unit")}).` : `No cost has been entered for ${what} in ${at.where}, so there is no total to show.`;
  if (priced.length) out.headline = { label: "Total cost", value: rupees(total) };

  if (label) {
    const rows = [...list].sort((a, b) => b.cost - a.cost).map((r) => ({ ...entryRow(r, scope), total: r.cost || null, each: r.price?.each ?? null }));
    out.tables.push(table(entryColumns(scope, at, [M("total", "Total cost"), M("each", "Price of one unit", { noTotal: true })]), rows, { title: "How it adds up", total: true }));
  } else if (priced.length || list.length > 1) {
    const codes = new Set(list.map((r) => r.code));
    const level = codes.size > 1 ? "code" : at.labs.length === 1 || scope.labId ? "entry" : at.department ? "lab" : "department";
    if (level === "entry") {
      const rows = [...list].sort((a, b) => b.cost - a.cost).map((r) => ({ ...entryRow(r, scope), total: r.cost || null }));
      out.tables.push(table([C("name", "Equipment", { link: true }), N("units", "Units"), M("total", "Total cost")], rows, { title: "Entry by entry", total: true }));
    } else {
      const heading = { code: "College", department: "Department", lab: "Lab" }[level];
      const rows = groupBy(list, (r) => (level === "lab" ? r.labId : r[level]), (r) => ({ group: r[level], entries: 0, priced: 0, without: 0, units: 0, total: 0, to: level === "lab" ? labUrl({ id: r.labId, code: r.code }, scope) : level === "department" ? deptUrl(r.code, r.department, scope) : `/c/${lc(r.code)}/dashboard` }),
        (g, r) => { g.entries++; if (r.price) g.priced++; else g.without++; g.units += r.units; g.total += r.cost; }).sort((a, b) => b.total - a.total || a.group.localeCompare(b.group));
      out.tables.push(table([C("group", heading, { link: true }), N("entries", "Entries"), N("priced", "With cost"), N("without", "No cost"), N("units", "Units"), M("total", "Total cost")], rows, { title: `${heading} by ${heading.toLowerCase()}`, total: true }));
    }
  }
  const without = list.length - priced.length;
  if (priced.length && without) out.notes.push(`${plural(without, "entry")} of ${list.length} ${without === 1 ? "has" : "have"} no cost entered, so the total does not include ${without === 1 ? "it" : "them"}.`);
  const waiting = priced.filter((r) => !(r.published && r.status === "approved"));
  if (priced.length) out.notes.push(waiting.length ? `These are the latest figures as entered (the same basis as the dashboard). They include ${plural(waiting.length, "entry")} worth ${rupees(sum(waiting, (r) => r.cost))} not yet approved by the HOD.` : "These are the latest figures as entered (the same basis as the dashboard). All of them are approved.");
  const doubtful = priced.filter((r) => needsCostCheck(r.price)).length;
  if (doubtful) out.notes.push(`Please check ${plural(doubtful, "entry")}: the cost is very low for the number of units, so the price of one unit may have been typed as the total.`);

  if (scope.role === "chairman") out.links.push({ label: "Open the Chairman dashboard", to: "/chairman" });
  const code = new Set(list.map((r) => r.code)).size === 1 ? list[0].code : null;
  if (code && mayOpenDashboard(scope)) {
    if (!label && priced.length && at.labs.length <= 1) {
      const p = new URLSearchParams({ m: "prices" });
      if (at.department) p.set("dept", at.department);
      if (at.labs.length === 1) p.set("lab", String(at.labs[0].id));
      p.set("n", String(priced.length));
      out.links.push({ label: "Show every cost behind this total", to: `/c/${lc(code)}/proof?${p}` });
    }
    out.links.push({ label: "Open the dashboard", to: `/c/${lc(code)}/dashboard` });
  }
  return out;
}

function priceRankAnswer(q, scope, at, list, label) {
  const cheap = q.intent === "cheapest";
  const priced = list.filter((r) => r.price).sort((a, b) => (cheap ? a.price.each - b.price.each : b.price.each - a.price.each) || a.name.localeCompare(b.name));
  const title = `${cheap ? "Lowest" : "Highest"} price of one unit${label ? ` among ${label}` : ""} · ${at.where}`;
  if (!priced.length) return { type: "cost", title, summary: `No cost has been entered for ${label || "equipment"} in ${at.where}, so I cannot compare prices.`, notes: at.notes };
  const rows = priced.slice(0, q.top || 10).map((r) => ({ ...entryRow(r, scope), each: r.price.each, total: r.cost }));
  const first = priced[0];
  return { type: "cost", title, summary: `${first.name} in ${labName(first.lab)} (${first.department}, ${first.code}) is the ${cheap ? "cheapest" : "costliest"}: ${rupees(first.price.each)} for one unit.`,
    headline: { label: "Price of one unit", value: rupees(first.price.each) },
    tables: [table(entryColumns(scope, at, [M("each", "Price of one unit", { noTotal: true }), M("total", "Total cost", { noTotal: true })]), rows)],
    notes: [...at.notes, "Price of one unit = total cost ÷ number of units.", ...(list.length > priced.length ? [`${plural(list.length - priced.length, "entry")} without a cost ${list.length - priced.length === 1 ? "is" : "are"} not compared.`] : [])] };
}

function conditionAnswer(q, scope, at, list, label) {
  const want = q.condition;
  const count = (r) => (want === "repair" ? r.repair : want === "not_in_use" ? r.notInUse : want === "working" ? r.working : want === "all" ? r.units : r.repair + r.notInUse);
  const found = list.filter((r) => count(r) > 0);
  const total = sum(list, (r) => r.units), repair = sum(list, (r) => r.repair), unused = sum(list, (r) => r.notInUse), unknown = sum(list, (r) => r.unknown), working = sum(list, (r) => r.working);
  const what = label || "equipment";
  const name = { repair: "Needing repair", not_in_use: "Not in use", not_working: "Not working", working: "Working", all: "Condition" }[want];
  const n = sum(found, count);
  const summary = want === "all" ? `Of ${plural(total, "unit")} of ${what}: ${working} working, ${repair} need repair, ${unused} not in use${unknown ? `, ${unknown} with no condition recorded` : ""}.`
    : n ? `${n} of ${plural(total, "unit")}${what === "equipment" ? "" : ` of ${what}`} ${{ repair: n === 1 ? "needs repair" : "need repair", not_in_use: `${n === 1 ? "is" : "are"} not in use`, not_working: `${n === 1 ? "is" : "are"} not working (${repair} need repair, ${unused} not in use)`, working: `${n === 1 ? "is" : "are"} working` }[want]}.`
      : `No units of ${what} are recorded as ${name.toLowerCase()} (${plural(total, "unit")} checked).`;
  const shown = want === "all" ? list.filter((r) => r.repair + r.notInUse > 0) : found;
  const colleges = groupBy(shown, (r) => r.code, (r) => ({ group: r.college, code: r.code, entries: 0, repair: 0, notInUse: 0, working: 0, to: scope.role === "chairman" ? `/chairman/college/${r.code}` : scope.mode === "public" ? `/explore/c/${lc(r.code)}` : `/c/${lc(r.code)}/dashboard` }),
    (g, r) => { g.entries++; g.repair += r.repair; g.notInUse += r.notInUse; g.working += r.working; }).sort((a, b) => b.repair + b.notInUse - (a.repair + a.notInUse) || a.group.localeCompare(b.group));
  const wanted = { repair: [N("repair", "Units needing repair")], not_in_use: [N("notInUse", "Units not in use")], not_working: [N("repair", "Need repair"), N("notInUse", "Not in use")], all: [N("repair", "Need repair"), N("notInUse", "Not in use")], working: [N("working", "Working units")] }[want];
  const byCollege = acrossColleges(scope, at) && colleges.length ? [table([C("group", "College", { link: true }), N("entries", "Entries"), ...wanted], colleges, { title: "College by college", total: true })] : [];
  const named = byCollege.length ? ` Colleges: ${colleges.map((c) => `${c.code} (${sum(wanted, (w) => c[w.key])})`).join(", ")}.` : "";
  return { type: "condition", title: `${name} · ${label ? `${label} · ` : ""}${at.where}`, summary: `${summary}${named}`, headline: want === "all" ? null : { label: `${name} units`, value: String(n) },
    tables: shown.length ? [...byCollege, table(entryColumns(scope, at, [N("working", "Working"), N("repair", "Need repair"), N("notInUse", "Not in use")]), shown.map((r) => entryRow(r, scope)), { title: want === "all" ? "Entries with a problem" : "Entries", total: true })] : [],
    notes: [...at.notes, ...(unknown && want !== "all" ? [`${plural(unknown, "unit")} ${unknown === 1 ? "has" : "have"} no condition recorded.`] : [])] };
}

function byPlace(scope, at, list) {
  const codes = new Set(list.map((r) => r.code));
  const level = codes.size > 1 ? "code" : at.labs.length || at.department || scope.labId ? "lab" : "department";
  const heading = { code: "College", department: "Department", lab: "Lab" }[level];
  const rows = groupBy(list, (r) => (level === "lab" ? r.labId : r[level]), (r) => ({ group: r[level], units: 0, working: 0, labIds: new Set(), to: level === "lab" ? labUrl({ id: r.labId, code: r.code }, scope) : level === "department" ? deptUrl(r.code, r.department, scope) : null }),
    (g, r) => { g.units += r.units; g.working += r.working; g.labIds.add(r.labId); }).map(({ labIds, ...g }) => ({ ...g, labs: labIds.size })).sort((a, b) => b.units - a.units || a.group.localeCompare(b.group));
  return table([C("group", heading, { link: true }), ...(level === "lab" ? [] : [N("labs", "Labs")]), N("units", "Units"), N("working", "Working")], rows, { title: `${heading} by ${heading.toLowerCase()}`, total: true });
}
const kindsText = (list) => {
  const kinds = groupBy(list.filter((r) => r.subtype), (r) => r.subtype, (r) => ({ name: r.subtype, units: 0 }), (g, r) => { g.units += r.units; });
  return kinds.length > 1 ? ` (${kinds.map((k) => `${k.units} ${k.name.toLowerCase()}`).join(", ")})` : "";
};
const pendingNote = (scope, list) => {
  const n = scope.mode === "public" ? 0 : list.filter((r) => !(r.published && r.status === "approved")).length;
  return n ? [`Includes ${plural(n, "entry")} not yet approved by the HOD.`] : [];
};

/** " Colleges: VWU (8 units), VIT (2 units)." when more than one college is in the answer, so each is named. */
function collegesText(list) {
  const c = groupBy(list, (r) => r.code, (r) => ({ code: r.code, units: 0 }), (g, r) => { g.units += r.units; }).sort((a, b) => b.units - a.units);
  return c.length > 1 ? ` Colleges: ${c.map((x) => `${x.code} (${plural(x.units, "unit")})`).join(", ")}.` : "";
}

function countAnswer(q, scope, at, list, label) {
  const units = sum(list, (r) => r.units), unknown = sum(list, (r) => r.unknown), working = sum(list, (r) => r.working);
  const labs = new Set(list.map((r) => r.labId)).size;
  return { type: "count", title: `${q.intent === "count" ? `How many ${label || "equipment units"}` : label || "All equipment"} · ${at.where}`, headline: { label: "Units", value: units.toLocaleString("en-IN") },
    summary: `${plural(units, "unit")}${label ? ` of ${label}` : ""}${kindsText(list)} in ${plural(labs, "lab")}, from ${plural(list.length, "entry")}.${unknown === units ? "" : ` ${working} working.`}${collegesText(list)}`,
    tables: [byPlace(scope, at, list), table(entryColumns(scope, at), list.map((r) => entryRow(r, scope)), { title: "Entries counted (names as typed)", total: true })],
    notes: [...at.notes, ...pendingNote(scope, list), ...(unknown ? [`${plural(unknown, "unit")} ${unknown === 1 ? "has" : "have"} no condition recorded.`] : [])] };
}

function whereAnswer(q, scope, at, list, label) {
  const rows = groupBy(list, (r) => r.labId, (r) => ({ lab: r.lab, department: r.department, code: r.code, location: r.location, units: 0, names: new Set(), to: labUrl({ id: r.labId, code: r.code }, scope) }),
    (g, r) => { g.units += r.units; g.names.add(r.name); }).map(({ names, ...g }) => ({ ...g, names: [...names].join(", ") })).sort((a, b) => b.units - a.units || a.lab.localeCompare(b.lab));
  const first = rows[0];
  return { type: "where", title: `Where: ${label} · ${at.where}`,
    summary: rows.length === 1 ? `${label}: ${plural(first.units, "unit")} in ${labName(first.lab)}, ${first.department}, ${first.code}${first.location ? ` (${first.location})` : ""}.` : `${label}: ${plural(sum(rows, (r) => r.units), "unit")} in ${plural(rows.length, "lab")}.${collegesText(list)}`,
    tables: [table([C("lab", "Lab", { link: true }), C("department", "Department"), C("code", "College"), C("location", "Location"), C("names", "Name as entered"), N("units", "Units")], rows, { total: true })],
    notes: [...at.notes, ...pendingNote(scope, list)] };
}

function labsList(scope, at, labs, records, departmentsOnly) {
  const rows = labs.map((l) => { const rs = records.filter((r) => r.labId === l.id); return { lab: l.name, department: l.department, code: l.code, incharge: l.incharge || l.contact || "", location: l.where, entries: rs.length, units: sum(rs, (r) => r.units), to: labUrl(l, scope) }; });
  if (departmentsOnly) {
    const deps = groupBy(rows, (r) => `${r.code}|${r.department}`, (r) => ({ department: r.department, code: r.code, labs: 0, entries: 0, units: 0, to: deptUrl(r.code, r.department, scope) }), (g, r) => { g.labs++; g.entries += r.entries; g.units += r.units; });
    return { type: "list", title: `Departments · ${at.where}`, headline: { label: "Departments", value: String(deps.length) }, summary: `${plural(deps.length, "department")} with labs in ${at.where}.`,
      tables: [table([C("department", "Department", { link: true }), C("code", "College"), N("labs", "Labs"), N("entries", "Entries"), N("units", "Units")], deps, { total: true })], notes: at.notes };
  }
  return { type: "list", title: `Labs · ${at.where}`, headline: { label: "Labs", value: String(rows.length) }, summary: `${plural(rows.length, "lab")} in ${at.where}.`,
    tables: [table([C("lab", "Lab", { link: true }), C("department", "Department"), C("code", "College"), C("incharge", "Coordinator"), C("location", "Location"), N("entries", "Entries"), N("units", "Units")], rows, { total: true })], notes: at.notes };
}

function inchargeAnswer(scope, at, labs) {
  if (labs.length === 1) {
    const l = labs[0];
    return { type: "incharge", title: `Lab coordinator · ${labName(l.name)}`, summary: l.incharge ? `${l.incharge} is the coordinator of ${labName(l.name)} (${l.department}, ${l.code})${l.where ? `, ${l.where}` : ""}.${l.incharge_email ? ` Email: ${l.incharge_email}.` : ""}` : l.contact ? `No coordinator account is set for ${labName(l.name)}. Its equipment records name ${l.contact} as the contact person${l.where ? ` (${l.where})` : ""}.` : `No coordinator is recorded for ${labName(l.name)}.`,
      links: [{ label: "Open the lab", to: labUrl(l, scope) }], notes: at.notes };
  }
  const rows = labs.map((l) => ({ lab: l.name, department: l.department, code: l.code, incharge: l.incharge || (l.contact ? `${l.contact} (contact in equipment records)` : "Not recorded"), email: l.incharge_email || "", location: l.where, to: labUrl(l, scope) }));
  return { type: "incharge", title: `Lab coordinators · ${at.where}`, summary: `Coordinators of ${plural(rows.length, "lab")}. Name a lab to ask about just one.`,
    tables: [table([C("lab", "Lab", { link: true }), C("department", "Department"), C("code", "College"), C("incharge", "Coordinator"), ...(scope.mode === "public" ? [] : [C("email", "Email")]), C("location", "Location")], rows)], notes: at.notes };
}

async function hodsAnswer(scope, at, context) {
  if (scope.mode === "public") return { type: "unknown", title: "I do not have that information", summary: "Details of Heads of Department are not part of the published records." };
  const [rows] = await pool.query("SELECT u.name, u.email, u.department, u.college_id, c.code FROM users u JOIN colleges c ON c.id = u.college_id WHERE u.role = 'hod' AND u.status = 'active' ORDER BY c.sort_order, u.department");
  const list = rows.filter((h) => (scope.mode === "all" || (h.college_id === scope.collegeId && (!scope.department || h.department === scope.department))) && (!at.department || h.department === at.department) && (!at.codes.length || at.codes.includes(h.code)));
  if (!list.length) return nothingKnown("a Head of Department", at.where);
  return { type: "list", title: `Heads of Department · ${at.where}`, summary: list.length === 1 ? `${list[0].name} is the HOD of ${list[0].department}, ${list[0].code}. Email: ${list[0].email}.` : `${list.length} Heads of Department.`,
    tables: [table([C("name", "Name"), C("department", "Department"), C("code", "College"), C("email", "Email")], list)], notes: at.notes };
}

function specAnswer(q, scope, at, match) {
  const list = match.list;
  const mention = match.how === "mention";
  const notes = [...at.notes];
  if (mention) notes.push("No equipment has this as its name. These records mention it in their details.");
  if (scope.mode === "public" && q.purchase) notes.push("Purchase, warranty and service details are not public.");
  if (list.length <= 3) return { type: "details", title: `${match.label} · ${at.where}`, summary: list.length === 1 ? `${list[0].name}: ${plural(list[0].units, "unit")} in ${labName(list[0].lab)}, ${list[0].department}, ${list[0].code}.` : `${plural(list.length, "entry")} found for ${match.label}.`, cards: list.map((r) => card(r, scope, q)), notes };
  const rows = list.map((r) => ({ ...entryRow(r, scope), main: specParts(r).main.slice(0, 4).map(([k, v]) => `${k}: ${v}`).join("; ").slice(0, 220) || "Not entered" }));
  return { type: "details", title: `${match.label} · ${at.where}`, summary: `${plural(list.length, "entry")} (${plural(sum(list, (r) => r.units), "unit")}) found for ${match.label}. Open one, or add a lab or department to your question, to see its full specifications.`,
    tables: [table(entryColumns(scope, at, [C("main", "Main specifications")]), rows)], notes };
}

function labAnswer(scope, at, lab, list) {
  return { type: "lab", title: `${labName(lab.name)} · ${lab.department}, ${lab.code}`,
    summary: `${plural(list.length, "entry")} (${plural(sum(list, (r) => r.units), "unit")}).${lab.incharge ? ` Coordinator: ${lab.incharge}.` : ""}${lab.where ? ` Location: ${lab.where}.` : ""}`,
    tables: list.length ? [table([C("name", "Equipment", { link: true }), C("brand", "Make / model"), N("units", "Units"), N("working", "Working")], list.map((r) => ({ ...entryRow(r, scope), brand: [r.data.manufacturer, r.data.model].filter(Boolean).join(" ") })), { total: true })] : [],
    links: [{ label: "Open the lab", to: labUrl(lab, scope) }], notes: [...at.notes, ...pendingNote(scope, list)] };
}

const MONEY_INTENTS = new Set(["cost", "costliest", "cheapest"]);

/** The answer for a parsed question, or null when it is not a question this can answer (then the ordinary search results are shown). */
async function build(q, scope, context, records) {
  const money = MONEY_INTENTS.has(q.intent);
  if (money && scope.mode === "public") return {
    type: "denied", title: "Cost information is not public",
    summary: scope.signedIn ? "You are looking at published information. Choose “Mine” to see the cost figures your role allows." : "Please sign in to see the cost figures your role allows.",
    links: scope.signedIn ? [] : [{ label: "Sign in", to: "/login" }],
  };
  const at = narrow(q, scope, context, records);
  if (at.refuse) return at.refuse;
  const scopedLabs = context.labs.filter((l) => inScope(scope, l) && (!at.codes.length || at.codes.includes(l.code)) && (!q.department || l.department === q.department) && (!at.labs.length || at.labs.some((x) => x.id === l.id)));

  // A lab without a recorded location or coordinator shows what its equipment records say.
  const fromRecords = (l, k) => [...new Set(records.filter((r) => r.labId === l.id).map((r) => r[k]).filter(Boolean))][0] || "";
  context.labs = context.labs.map((l) => ({ ...l, where: place(l) || fromRecords(l, "location"), contact: l.incharge ? "" : fromRecords(l, "contact") }));
  for (let i = 0; i < scopedLabs.length; i++) scopedLabs[i] = context.labs.find((l) => l.id === scopedLabs[i].id);
  at.labs = at.labs.map((x) => context.labs.find((l) => l.id === x.id));

  // The equipment the question is about, if it names any.
  let match = null;
  if (q.subject) {
    match = matchEquipment(q.subject, at.list);
    if (!match && q.shortSubject) match = matchEquipment(q.shortSubject, at.list);
    if (!match) return q.intent ? nothingKnown(`“${q.subject}”`, at.where) : null;
  }
  const list = match ? match.list : at.list;
  const label = match ? match.label : "";
  const named = at.labs.length || q.department || q.colleges.length;

  if (q.countOf && !match) return labsList(scope, at, scopedLabs, at.list, q.countOf === "departments");
  if (q.intent === "incharge") {
    const ids = match ? new Set(list.map((r) => r.labId)) : null;
    const labs = ids ? scopedLabs.filter((l) => ids.has(l.id)) : scopedLabs;
    return labs.length ? inchargeAnswer(scope, at, labs) : nothingKnown("a lab coordinator", at.where);
  }
  if (q.intent === "hods") return match ? nothingKnown(`“${q.subject}”`, at.where) : hodsAnswer(scope, at, context);
  if (!match && q.listOf && !money && q.intent !== "condition" && !q.asksEquipment && (!q.intent || q.intent === "where" || q.intent === "spec")) return labsList(scope, at, scopedLabs, at.list, q.listOf === "departments");
  if (!list.length) return q.intent || named ? noRecords(at.where) : null;
  if (q.intent === "condition" && q.condition === "working" && !match && !named && !q.asksEquipment) return { type: "clarify", title: "Which equipment?", summary: "Please name the equipment, lab or department, for example “Are the projectors in IT working?”." };

  if (q.intent === "cost") return costAnswer(q, scope, at, list, label);
  if (q.intent === "costliest" || q.intent === "cheapest") return priceRankAnswer(q, scope, at, list, label);
  if (q.intent === "condition") return conditionAnswer(q, scope, at, list, label);
  if (q.intent === "count") return countAnswer(q, scope, at, list, label);
  if (q.intent === "where") {
    if (match) return whereAnswer(q, scope, at, list, label);
    if (at.labs.length === 1) return labAnswer(scope, at, at.labs[0], list);
    return labsList(scope, at, scopedLabs, at.list, false);
  }
  if (match) return specAnswer(q, scope, at, match);
  if (at.labs.length === 1) return labAnswer(scope, at, at.labs[0], list);
  if (named) return q.asksEquipment ? countAnswer(q, scope, at, list, "") : labsList(scope, at, scopedLabs, at.list, false);
  if (q.intent === "spec") return { type: "clarify", title: "Which equipment?", summary: "Please name the equipment or the lab, for example “GPU server specification”." };
  return null;
}

const INTENT_LABEL = { cost: "Total cost", costliest: "Costliest", cheapest: "Lowest price", condition: "Condition", count: "Count", where: "Location", incharge: "Coordinator", hods: "Heads of Department", spec: "Details" };

// When the plain rules cannot read a sentence, the AI may say what is being asked, and nothing more: it sees only the question,
// never any record, and the answer is still worked out above with the same access limits.
async function aiReading(question) {
  const j = await groq.askJson(
    `You label a question about college laboratory equipment. Reply with JSON only: {"intent": one of "cost","costliest","cheapest","condition","count","where","incharge","hods","spec","none", "subject": the equipment being asked about in as few words as possible using ordinary equipment words (for example "computer", "projector", "gpu server"), or "" if none}. Use "none" if the question is not about equipment, labs or their staff. Never answer the question.`,
    String(question), 80);
  if (!j || !INTENT_LABEL[j.intent]) return null;
  return { intent: j.intent, subject: String(j.subject || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").trim().slice(0, 80) };
}

async function answer(question, scope) {
  const context = await loadContext(scope.mode === "public");
  const records = await loadRecords(scope, context);
  const q = parse(question, context);
  let out = await build(q, scope, context, records);
  if ((!out || out.type === "unknown") && groq.configured() && String(question).trim().split(/\s+/).length >= 3) {
    const ai = await aiReading(question);
    if (ai) {
      const second = await build({ ...q, intent: ai.intent, subject: ai.subject, shortSubject: null }, scope, context, records);
      if (second && !["unknown", "clarify"].includes(second.type)) out = { ...second, aiRead: `${INTENT_LABEL[ai.intent]}${ai.subject ? `: ${ai.subject}` : ""}` };
    }
  }
  return out;
}

module.exports = { answer };
