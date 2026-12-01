// The Chairman's module (mounted at /api/chairman): every college together, college by college, equipment-wise and lab-wise.
// Reading only. Open to the Chairman and the central administrator.
const express = require("express");
const pool = require("../../db/pool");
const { requireAuth } = require("../../core/middleware");
const F = require("./facts");
const { chairmanProof } = require("./proof");

const router = express.Router();
router.use(requireAuth, async (req, res, next) => {
  try {
    const [[u]] = await pool.query("SELECT role, must_change_password FROM users WHERE id = ? AND status = 'active'", [req.user.id]);
    if (!u) return res.status(401).json({ error: "Session expired." });
    if (u.role !== "chairman" && u.role !== "admin") return res.status(403).json({ error: "This is the Chairman's view." });
    if (u.must_change_password) return res.status(403).json({ error: "Please change your default password first." });
    res.set("Cache-Control", "no-store");
    next();
  } catch (err) { console.error("chairman auth:", err.message); res.status(500).json({ error: "Server error." }); }
});
const wrap = (fn) => async (req, res) => {
  try { const out = await fn(await F.load(), req); if (!out) return res.status(404).json({ error: "Not found." }); res.json(out); }
  catch (err) { console.error("chairman:", err.message); res.status(500).json({ error: "Something went wrong while preparing this. Please try again." }); }
};

const sorted = (list, key) => [...list].sort((a, b) => b[key] - a[key] || String(a.label).localeCompare(String(b.label)));
const series = (list, keyOf) => [...F.groupBy(list, keyOf)].map(([label, es]) => ({ label: String(label), ...F.figures(es) }));

const people = (data, filter) => {
  const list = data.people.filter(filter);
  const count = (...roles) => list.filter((p) => roles.includes(p.role)).length;
  return { principals: count("principal"), hods: count("hod"), coordinators: count("lab_incharge"), collegeAdmins: count("college_admin"), eventPeople: count("event_coordinator", "event_member") };
};
/** Everything counted for a part of the society (all of it, or one college). */
function totals(data, filter) {
  const es = data.equipment.filter(filter), labs = data.labs.filter(filter), events = data.events.filter(filter);
  const withEntries = new Set(es.map((e) => e.labId));
  return {
    ...F.figures(es), departments: F.departmentsOf(labs, es), labs: labs.length, emptyLabs: labs.filter((l) => !withEntries.has(l.id)).length, blocks: new Set(es.map((e) => e.block)).size,
    events: events.length, publishedEvents: events.filter((e) => e.status === "published").length, eventFiles: events.reduce((t, e) => t + e.files, 0), ...people(data, filter),
  };
}
function charts(list) {
  const priced = list.filter((e) => e.price);
  return {
    categories: sorted(series(list, (e) => e.category), "units"),
    boughtPerYear: series(list, (e) => e.year || "none").sort((a, b) => (a.label === "none" ? 1 : b.label === "none" ? -1 : a.label.localeCompare(b.label))),
    priceBands: F.PRICE_BANDS.map((b) => ({ key: b.key, label: b.label, entries: priced.filter((e) => F.bandOf(e.price.each).key === b.key).length })),
    costliest: [...priced].sort((a, b) => b.price.each - a.price.each || a.name.localeCompare(b.name)).slice(0, 10).map((e) => ({ id: e.id, label: `${e.name} · ${e.lab} (${e.department}, ${e.college})`, value: e.price.each })),
    funding: sorted(series(list, (e) => e.funding), "entries"),
  };
}
/** One block per kind of equipment, naming every college that has it. */
function blockList(data, list) {
  const everywhere = F.groupBy(data.equipment, (e) => e.block);
  return [...F.groupBy(list, (e) => e.block)].map(([slug, es]) => {
    const b = data.blocks.get(slug);
    const kinds = Object.fromEntries([...F.groupBy(es.filter((e) => e.subtype), (e) => e.subtype)].map(([k, v]) => [k, F.figures(v).units]));
    const colleges = data.colleges.map((c) => ({ code: c.code, name: c.name, es: es.filter((e) => e.college === c.code) })).filter((c) => c.es.length)
      .map(({ es: mine, ...c }) => ({ ...c, ...F.figures(mine), labs: new Set(mine.map((e) => e.labId)).size })).sort((a, b) => b.units - a.units);
    return { slug, name: b.name, category: b.category, about: b.about, kinds, ...F.figures(es), labs: new Set(es.map((e) => e.labId)).size, shared: new Set(everywhere.get(slug).map((e) => e.college)).size > 1, names: [...new Set(es.map((e) => e.name))].sort(), colleges };
  }).sort((a, b) => b.units - a.units || a.name.localeCompare(b.name));
}
const labRows = (data, filter) => {
  const by = F.groupBy(data.equipment, (e) => e.labId);
  return data.labs.filter(filter).map((l) => ({ ...l, ...F.figures(by.get(l.id) || []) })).sort((a, b) => a.college.localeCompare(b.college) || a.department.localeCompare(b.department) || a.name.localeCompare(b.name));
};
const head = (data, c) => {
  const principal = data.people.find((p) => p.college === c.code && p.role === "principal");
  return { code: c.code, name: c.name, city: c.city, principal: principal ? { name: principal.name, email: principal.email } : null };
};
const collegeRows = (data) => data.colleges.map((c) => ({ ...head(data, c), ...totals(data, (x) => x.college === c.code) }));

router.get("/overview", wrap((data) => {
  const blocks = blockList(data, data.equipment);
  const colleges = collegeRows(data);
  return {
    totals: { ...totals(data, () => true), colleges: colleges.length, collegesWithData: colleges.filter((c) => c.entries || c.labs).length, collegesWithoutData: colleges.filter((c) => !c.entries && !c.labs).length, shared: blocks.filter((b) => b.shared).length },
    colleges, charts: charts(data.equipment), shared: blocks.filter((b) => b.shared).slice(0, 8),
  };
}));

router.get("/college/:code", wrap((data, req) => {
  const c = data.colleges.find((x) => x.code === String(req.params.code).toUpperCase());
  if (!c) return null;
  const mine = (x) => x.college === c.code;
  const es = data.equipment.filter(mine);
  const labs = labRows(data, mine);
  const departments = [...new Set([...labs, ...es].map((x) => x.department))].sort().map((d) => ({
    department: d, hods: data.people.filter((p) => mine(p) && p.role === "hod" && p.department === d).map((p) => ({ name: p.name, email: p.email })),
    labs: labs.filter((l) => l.department === d).length, events: data.events.filter((e) => mine(e) && e.department === d).length, ...F.figures(es.filter((e) => e.department === d)),
  }));
  return { college: head(data, c), totals: totals(data, mine), departments, labs, blocks: blockList(data, es), charts: charts(es), events: data.events.filter(mine) };
}));

router.get("/equipment", wrap((data, req) => {
  const code = String(req.query.college || "");
  const list = code ? data.equipment.filter((e) => e.college === code) : data.equipment;
  return { blocks: blockList(data, list), colleges: data.colleges.filter((c) => data.equipment.some((e) => e.college === c.code)).map((c) => ({ code: c.code, name: c.name })), totals: F.figures(list) };
}));

router.get("/equipment/:slug", wrap((data, req) => {
  const es = data.equipment.filter((e) => e.block === req.params.slug);
  if (!es.length) return null;
  const block = blockList(data, es)[0];
  const tree = block.colleges.map((c) => ({
    ...c,
    departments: [...F.groupBy(es.filter((e) => e.college === c.code), (e) => e.department)].sort((a, b) => a[0].localeCompare(b[0])).map(([department, list]) => ({
      department, ...F.figures(list),
      labs: [...F.groupBy(list, (e) => e.labId)].map(([labId, rows]) => ({ labId, lab: rows[0].lab, ...F.figures(rows), rows: rows.map((e) => ({ id: e.id, name: e.name, variant: e.variant, brand: e.brand, year: e.year, units: e.units, working: e.working, repair: e.repair, notInUse: e.notInUse, cost: e.cost || null, each: e.price?.each ?? null, vendor: e.vendor, status: e.statusLabel })) })).sort((a, b) => a.lab.localeCompare(b.lab)),
    })),
  }));
  return { block, tree, notIn: data.colleges.filter((c) => !block.colleges.some((x) => x.code === c.code)).map((c) => ({ code: c.code, name: c.name, hasRecords: data.equipment.some((e) => e.college === c.code) })) };
}));

router.get("/labs", wrap((data) => ({ labs: labRows(data, () => true), colleges: data.colleges.map((c) => ({ code: c.code, name: c.name })) })));
router.get("/events", wrap((data) => ({ events: data.events, colleges: data.colleges.map((c) => ({ code: c.code, name: c.name })) })));
router.get("/people", wrap((data) => ({ people: data.people, colleges: data.colleges.map((c) => ({ code: c.code, name: c.name })), totals: people(data, () => true) })));
router.get("/proof", wrap((data, req) => chairmanProof(data, req.query)));

module.exports = { router };
