// Everything the Chairman's screens are made from, for all colleges at once: the latest figures as entered (the same basis
// as the Principal's dashboard). Every number on screen and every proof table use the same filter and the same adding up.
const pool = require("../../db/pool");
const { familyOf, singular } = require("../../core/families");
const { nameKey, conditionOf, costOf } = require("../../core/equipment");
const { unitPrice, PRICE_BANDS, bandOf, needsCostCheck } = require("../../core/money");
const { findTemplate, HIGH_VALUE_RUPEES } = require("../labs/formSpec");

const num = (v) => Number(v) || 0;
const text = (v) => String(v ?? "").trim();
const place = (x) => [x.building, x.floor && `Floor ${x.floor}`, x.room && `Room ${x.room}`].filter(Boolean).join(", ");
const slug = (k) => k.replace(/ /g, "-");
const STATUS_LABEL = { draft: "Draft", submitted: "Awaiting HOD", rejected: "Sent back", approved: "Approved" };
const NOT_GIVEN = "Not recorded";

async function load() {
  const [colleges] = await pool.query("SELECT id, code, name, city FROM colleges WHERE is_central = 0 ORDER BY sort_order, id");
  const byId = new Map(colleges.map((c) => [c.id, c]));
  const [labRows] = await pool.query(
    `SELECT l.id, l.college_id, l.department, l.name, l.building, l.floor, l.room, l.contact_name, u.name AS incharge, u.email AS incharge_email
       FROM labs l LEFT JOIN users u ON u.id = l.incharge_user_id ORDER BY l.department, l.name`);
  const labs = labRows.filter((l) => byId.has(l.college_id)).map((l) => ({ id: l.id, college: byId.get(l.college_id).code, department: l.department, name: l.name, incharge: l.incharge || "", contact: l.contact_name || "", email: l.incharge_email || "", location: place(l) }));
  const labById = new Map(labs.map((l) => [l.id, l]));

  const [rows] = await pool.query("SELECT e.id, e.name, e.template_key, e.status, e.data, (e.pub_data IS NOT NULL) AS published, e.lab_id, e.created_at FROM equipment e ORDER BY e.name");
  const year = new Date().getFullYear();
  const today = new Date(), soon = new Date(today.getTime() + 90 * 86400000);
  const equipment = rows.filter((r) => labById.has(r.lab_id)).map((r) => {
    const d = r.data ? JSON.parse(r.data) : {};
    const lab = labById.get(r.lab_id);
    const units = Math.max(1, Math.floor(num(d.quantity) || 1));
    const key = nameKey(r.name);
    const fam = familyOf(key, r.template_key);
    const blockKey = fam ? fam.key.replace(/-/g, " ") : singular(key);
    // older records keep the location on the equipment itself
    if (!lab.location) lab.location = place(d) || text(d.location_facility);
    if (!lab.incharge && !lab.contact) lab.contact = text(d.contact_name);
    return { id: r.id, name: r.name, variant: text(d.variant), block: slug(blockKey), fam, subtype: fam?.subtype || "", type: findTemplate(r.template_key)?.label || "Other",
      college: lab.college, department: lab.department, labId: lab.id, lab: lab.name, units, ...conditionOf(d, units), cost: costOf(d), price: unitPrice(d),
      brand: [d.manufacturer, d.model].filter(Boolean).join(" "), year: num(d.year_bought) || null, vendor: text(d.vendor_name), funding: text(d.funding_source) || NOT_GIVEN,
      status: r.status, statusLabel: r.published && r.status !== "approved" ? `${STATUS_LABEL[r.status] || r.status} (older copy published)` : STATUS_LABEL[r.status] || r.status, published: !!r.published,
      warrantyEnds: num(d.year_bought) && num(d.warranty_years) ? num(d.year_bought) + num(d.warranty_years) : null,
      amcEnd: text(d.amc_end), amcSoon: !!d.amc_end && new Date(d.amc_end) >= today && new Date(d.amc_end) <= soon, warrantyThisYear: num(d.year_bought) > 0 && num(d.warranty_years) > 0 && num(d.year_bought) + num(d.warranty_years) === year };
  });

  // One block per kind of equipment, across all colleges. A known kind takes its family name; otherwise the most used spelling.
  const blocks = new Map();
  for (const e of equipment) {
    let b = blocks.get(e.block);
    if (!b) blocks.set(e.block, (b = { slug: e.block, fam: e.fam, names: new Map(), types: new Map() }));
    b.names.set(e.name, (b.names.get(e.name) || 0) + 1);
    b.types.set(e.type, (b.types.get(e.type) || 0) + 1);
  }
  const top = (m) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  for (const b of blocks.values()) { b.name = b.fam ? b.fam.label : top(b.names); b.category = b.fam ? b.fam.category : top(b.types); b.about = b.fam?.about || ""; }
  for (const e of equipment) { e.blockName = blocks.get(e.block).name; e.category = blocks.get(e.block).category; delete e.fam; }

  const [people] = await pool.query("SELECT u.id, u.name, u.email, u.role, u.department, u.lab_name AS labName, u.status, u.college_id FROM users u ORDER BY u.department, u.name");
  const [events] = await pool.query(
    `SELECT e.id, e.college_id, e.name, e.type_key, e.department, e.academic_year, e.event_date, e.venue, e.status,
            (SELECT COUNT(*) FROM event_files f WHERE f.event_id = e.id) AS files, (SELECT COUNT(*) FROM event_files f WHERE f.event_id = e.id AND f.is_public = 1) AS publicFiles
       FROM events e ORDER BY e.academic_year DESC, e.created_at DESC`);
  return {
    colleges, labs, equipment, blocks,
    people: people.filter((p) => byId.has(p.college_id)).map((p) => ({ ...p, college: byId.get(p.college_id).code })),
    events: events.filter((e) => byId.has(e.college_id)).map((e) => ({ ...e, college: byId.get(e.college_id).code, files: num(e.files), publicFiles: num(e.publicFiles) })),
  };
}

// ---------- the same filter for figures and for their proof ----------
const STATES = {
  published: (e) => e.published, approved: (e) => e.status === "approved", awaiting: (e) => e.status === "submitted", sentback: (e) => e.status === "rejected", drafts: (e) => e.status === "draft", notapproved: (e) => e.status !== "approved",
};
const FILTERS = {
  college: (e, v) => e.college === v, dept: (e, v) => e.department === v, lab: (e, v) => e.labId === Number(v), block: (e, v) => e.block === v, kind: (e, v) => e.subtype === v,
  cat: (e, v) => e.category === v, funding: (e, v) => e.funding === v, year: (e, v) => (v === "none" ? !e.year : e.year === Number(v)),
  band: (e, v) => !!e.price && bandOf(e.price.each).key === v, state: (e, v) => (STATES[v] ? STATES[v](e) : true), id: (e, v) => e.id === Number(v),
};
const select = (list, q) => list.filter((e) => Object.entries(FILTERS).every(([k, f]) => !q[k] || f(e, String(q[k]))));

// Metrics over equipment entries: which entries make up the figure, and what is added up (none = the number of entries).
const METRICS = {
  entries: { unit: "entries" },
  units: { unit: "units", countBy: "units" },
  working: { pick: (e) => e.working > 0, unit: "working units", countBy: "working" },
  repair: { pick: (e) => e.repair > 0, unit: "units needing repair", countBy: "repair" },
  notuse: { pick: (e) => e.notInUse > 0, unit: "units not in use", countBy: "notInUse" },
  notworking: { pick: (e) => e.repair + e.notInUse > 0, unit: "units not working", countBy: "notWorking" },
  unknown: { pick: (e) => e.unknown > 0, unit: "units with no condition recorded", countBy: "unknown" },
  investment: { pick: (e) => e.cost > 0, unit: "rupees", countBy: "cost" },
  priced: { pick: (e) => !!e.price, unit: "entries with a cost" },
  nocost: { pick: (e) => !e.price, unit: "entries without a cost" },
  checkcost: { pick: (e) => needsCostCheck(e.price), unit: "entries with a cost to check" },
  highvalue: { pick: (e) => !!e.price && e.price.each > HIGH_VALUE_RUPEES, unit: "high-value entries" },
  warranty: { pick: (e) => e.warrantyThisYear, unit: "entries with warranty ending this year" },
  amc: { pick: (e) => e.amcSoon, unit: "entries with AMC ending within 90 days" },
};

/** The figures of one set of entries (the same arithmetic as METRICS). */
function figures(list) {
  const f = { entries: list.length, units: 0, working: 0, repair: 0, notInUse: 0, notWorking: 0, unknown: 0, investment: 0, priced: 0, noCost: 0, checkCost: 0, highValue: 0, published: 0, approved: 0, awaiting: 0, sentBack: 0, drafts: 0, notApproved: 0, warranty: 0, amc: 0 };
  for (const e of list) {
    f.units += e.units; f.working += e.working; f.repair += e.repair; f.notInUse += e.notInUse; f.notWorking += e.repair + e.notInUse; f.unknown += e.unknown; f.investment += e.cost;
    if (e.price) f.priced++; else f.noCost++;
    if (METRICS.checkcost.pick(e)) f.checkCost++;
    if (METRICS.highvalue.pick(e)) f.highValue++;
    if (e.published) f.published++;
    if (e.status === "approved") f.approved++; else f.notApproved++;
    if (e.status === "submitted") f.awaiting++; else if (e.status === "rejected") f.sentBack++; else if (e.status === "draft") f.drafts++;
    if (e.warrantyThisYear) f.warranty++;
    if (e.amcSoon) f.amc++;
  }
  return f;
}
function groupBy(list, keyOf) {
  const m = new Map();
  for (const x of list) { const k = keyOf(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return m;
}
const departmentsOf = (labs, equipment) => new Set([...labs, ...equipment].map((x) => `${x.college}|${x.department}`)).size;

module.exports = { load, select, figures, groupBy, departmentsOf, METRICS, STATES, PRICE_BANDS, bandOf, HIGH_VALUE_RUPEES, NOT_GIVEN, STATUS_LABEL };
