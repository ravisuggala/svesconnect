// College-wide, equipment-wise public summaries. Numbers are always counted exactly from the approved records;
// the wording is written by the Groq model when a key is set (only from public facts, never finance or documents), otherwise by a plain template.
const crypto = require("crypto");
const axios = require("axios");
const pool = require("../../db/pool");
const { findTemplate } = require("./formSpec");
const { familyOf, singular } = require("./families");

const nameKey = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 255);
const slug = (k) => k.replace(/ /g, "-");
const unslug = (s) => nameKey(String(s).replace(/-/g, " "));
const num = (v) => Number(v) || 0;
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.1-8b-instant";

const short = (v, m) => { const t = String(v || "").replace(/\s+/g, " ").trim(); return t.length > m ? `${t.slice(0, m - 1).trim()}…` : t; };
// Working units of one record; null when the record does not say.
const workingOf = (d, qty) => (d.units_working !== undefined ? num(d.units_working) : d.current_status === "Working" ? qty : d.current_status ? 0 : null);
const tally = (target, e) => {
  target.units += e.units;
  if (e.working === null) target.unknown += e.units; else { target.working += e.working; target.notWorking += Math.max(0, e.units - e.working); }
  if (e.subtype) target.subtypes[e.subtype] = (target.subtypes[e.subtype] || 0) + e.units;
};
const counters = () => ({ units: 0, working: 0, notWorking: 0, unknown: 0, subtypes: {} });

/** Groups published records into blocks (see families.js): block > department > lab > entries, all counted exactly. */
function buildBlocks(rows, catalogue = new Map(), photo = {}) {
  const map = new Map();
  for (const r of rows) {
    const d = r.data ? JSON.parse(r.data) : {};
    const key = nameKey(r.name);
    const fam = familyOf(key, r.template_key);
    const blockKey = fam ? fam.key.replace(/-/g, " ") : singular(key);
    let g = map.get(blockKey);
    if (!g) map.set(blockKey, (g = { key: blockKey, slug: slug(blockKey), name: fam ? fam.label : catalogue.get(key)?.name || r.name, isFamily: !!fam, about: fam?.about || "", category: fam?.category || null,
      subtypeNames: fam?.subtypes || [], purpose: "", types: {}, ...counters(), departments: new Map(), names: new Set(), brands: {}, courses: new Set(), specs: {}, years: [], photoId: null }));
    const qty = Math.max(1, Math.floor(num(d.quantity) || 1));
    const brand = [d.manufacturer, d.model].filter(Boolean).join(" ");
    const specs = (Array.isArray(d.spec_rows) ? d.spec_rows : []).filter((x) => x.k && x.v).map((x) => `${x.k}: ${x.v}`);
    const entry = { equipmentId: r.id, name: r.name, variant: d.variant || "", brand, year: d.year_bought || "", configuration: short(specs.join("; "), 220), status: d.current_status || "", photoId: photo[r.id] || null, units: qty, working: workingOf(d, qty), subtype: fam?.subtype || null };
    const type = findTemplate(r.template_key)?.label || "Other";
    g.types[type] = (g.types[type] || 0) + 1;
    tally(g, entry);
    let dep = g.departments.get(r.department);
    if (!dep) g.departments.set(r.department, (dep = { department: r.department, ...counters(), labs: new Map() }));
    tally(dep, entry);
    let lab = dep.labs.get(r.lab_id);
    if (!lab) dep.labs.set(r.lab_id, (lab = { labId: r.lab_id, lab: r.lab_name, ...counters(), entries: [] }));
    tally(lab, entry);
    lab.entries.push(entry);
    g.names.add(r.name);
    if (brand) g.brands[brand] = (g.brands[brand] || 0) + qty;
    if (d.courses_using) for (const c of String(d.courses_using).split(/\n|;/).map((x) => x.trim()).filter(Boolean)) g.courses.add(c.slice(0, 120));
    for (const t of specs) g.specs[t] = (g.specs[t] || 0) + 1;
    if (num(d.year_bought) > 1980) g.years.push(num(d.year_bought));
    if (!g.photoId && photo[r.id]) g.photoId = photo[r.id];
    if (!g.purpose && !fam) g.purpose = catalogue.get(key)?.purpose || String(d.description || "");
  }
  return [...map.values()].map((g) => {
    const departments = [...g.departments.values()].map((dep) => ({ ...dep, labs: [...dep.labs.values()].sort((a, b) => b.units - a.units || a.lab.localeCompare(b.lab)) })).sort((a, b) => a.department.localeCompare(b.department));
    return {
      key: g.key, slug: g.slug, name: g.name, isFamily: g.isFamily, about: g.about, purpose: g.isFamily ? g.about : g.purpose,
      category: g.category || Object.entries(g.types).sort((a, b) => b[1] - a[1])[0][0],
      units: g.units, working: g.unknown ? null : g.working, notWorking: g.notWorking, unknown: g.unknown,
      subtypeNames: g.subtypeNames, subtypes: g.subtypes, labCount: departments.reduce((t, d) => t + d.labs.length, 0), departments,
      names: [...g.names].sort((a, b) => a.localeCompare(b)),
      brands: Object.entries(g.brands).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, units]) => ({ name, units })),
      courses: [...g.courses].slice(0, 8),
      specs: Object.entries(g.specs).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t),
      yearFrom: g.years.length ? Math.min(...g.years) : null, yearTo: g.years.length ? Math.max(...g.years) : null,
      photoId: g.photoId,
    };
  }).sort((a, b) => b.units - a.units || a.name.localeCompare(b.name));
}

/** The same blocks for one lab's own page: each block with the entries of that lab. */
function labBlocks(rows, photo = {}) {
  return buildBlocks(rows.map((r) => ({ ...r, lab_id: 0, lab_name: "", department: "" })), new Map(), photo)
    .map((g) => ({ slug: g.slug, name: g.name, category: g.category, units: g.units, working: g.working, notWorking: g.notWorking, subtypes: g.subtypes, entries: g.departments[0].labs[0].entries }));
}

// All approved equipment of one college as blocks, with public facts only.
async function groups(collegeId) {
  const [rows] = await pool.query(
    `SELECT e.id, COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(e.pub_data, '$.name')), ''), e.name) AS name, e.template_key, e.pub_data AS data, e.approved_at, l.id AS lab_id, l.name AS lab_name, l.department
       FROM equipment e JOIN labs l ON l.id = e.lab_id WHERE e.college_id = ? AND e.pub_data IS NOT NULL ORDER BY name`, [collegeId]);
  const ids = rows.map((r) => r.id);
  const [photos] = ids.length ? await pool.query("SELECT equipment_id, MIN(id) AS id FROM equipment_files WHERE kind = 'photos' AND equipment_id IN (?) GROUP BY equipment_id", [ids]) : [[]];
  const photo = Object.fromEntries(photos.map((p) => [p.equipment_id, p.id]));
  const [cat] = await pool.query("SELECT name, name_key, purpose FROM equipment_catalog WHERE college_id = ?", [collegeId]);
  return buildBlocks(rows, new Map(cat.map((c) => [c.name_key, c])), photo);
}

/** A block by its web address; an older address made from one entered name leads to the block that now holds it. */
function findBlock(blocks, slugText) {
  const k = unslug(slugText);
  return blocks.find((g) => g.key === k) || blocks.find((g) => g.names.some((x) => nameKey(x) === k)) || null;
}

/** Every word typed must appear in the block's name, the names staff entered, its category or its brands. */
function matches(g, query) {
  const words = singular(nameKey(query)).split(" ").filter(Boolean);
  const hay = singular(nameKey([g.name, g.about, g.purpose, g.category, ...g.names, ...Object.keys(g.subtypes), ...g.brands.map((b) => b.name)].join(" ")));
  return words.every((w) => hay.includes(w));
}

// What the writer (template or AI) may use: public facts only.
const factsOf = (college, g) => ({
  college: college.name, equipment: g.name, category: g.category, purpose: g.purpose, totalUnits: g.units, workingUnits: g.working,
  ...(Object.keys(g.subtypes).length ? { unitsByKind: g.subtypes } : {}),
  labs: g.labCount, unitsByDepartment: g.departments.map((d) => ({ department: d.department, units: d.units })), brandsAndModels: g.brands.map((b) => `${b.name} (${b.units})`), yearsBought: g.yearFrom ? (g.yearFrom === g.yearTo ? `${g.yearFrom}` : `${g.yearFrom}-${g.yearTo}`) : null,
  usedForCourses: g.courses, mainSpecifications: g.isFamily ? [] : g.specs,
});

function templateSummary(college, g) {
  const parts = [`${g.name} at ${college.name}: ${g.units} unit${g.units === 1 ? "" : "s"} in ${g.labCount} lab${g.labCount === 1 ? "" : "s"} of ${g.departments.length} department${g.departments.length === 1 ? "" : "s"}${g.working !== null ? `, of which ${g.working} ${g.working === 1 ? "is" : "are"} working` : ""}.`];
  const kinds = Object.entries(g.subtypes);
  if (kinds.length > 1) parts.push(`This includes ${kinds.map(([k, v]) => `${v} ${k.toLowerCase()}`).join(" and ")}.`);
  if (!g.isFamily && g.purpose) parts.push(`It is used for ${g.purpose.replace(/^(to |for )/i, "").replace(/[.\s]+$/, "")}.`);
  if (g.brands.length) parts.push(`Makes and models include ${g.brands.map((b) => b.name).join(", ")}.`);
  return parts.join(" ");
}

async function askLLM(facts) {
  if (!process.env.GROK_API_KEY) return null;
  const prompt = `Write a clear, friendly summary (3 to 5 sentences, plain text) of one piece of college equipment for the public website.\n` +
    `Use ONLY the facts below. Do not invent anything. Mention the total units, the departments that have it, and what it is used for. Do not mention prices, vendors or documents.\n\nFACTS (JSON):\n${JSON.stringify(facts)}`;
  try {
    const r = await axios.post("https://api.groq.com/openai/v1/chat/completions",
      { model: GROQ_MODEL, messages: [{ role: "system", content: "You write short, accurate descriptions of college laboratory equipment." }, { role: "user", content: prompt }], temperature: 0.3, max_tokens: 350 },
      { headers: { Authorization: `Bearer ${process.env.GROK_API_KEY}`, "Content-Type": "application/json" }, timeout: 20000 });
    const t = String(r.data.choices?.[0]?.message?.content || "").trim();
    return t.length > 40 ? t : null;
  } catch (err) { console.error("Groq summary error:", err.response?.data || err.message); return null; }
}

const busy = new Set();
// Returns the text to show now. When the facts changed it returns the template wording at once and rewrites the AI text in the background.
async function summaryFor(college, g) {
  const facts = factsOf(college, g);
  const hash = crypto.createHash("sha1").update(JSON.stringify(facts)).digest("hex");
  const [[row]] = await pool.query("SELECT facts_hash, summary, source FROM equipment_summaries WHERE college_id = ? AND name_key = ?", [college.id, g.key]);
  if (row && row.facts_hash === hash) return { text: row.summary, source: row.source };
  const text = templateSummary(college, g);
  const id = `${college.id}:${g.key}`;
  if (process.env.GROK_API_KEY && !busy.has(id)) {
    busy.add(id);
    askLLM(facts).then(async (ai) => {
      await pool.query("REPLACE INTO equipment_summaries (college_id, name_key, facts_hash, summary, source) VALUES (?,?,?,?,?)", [college.id, g.key, hash, ai || text, ai ? "ai" : "template"]);
    }).catch(() => {}).finally(() => busy.delete(id));
  } else if (!process.env.GROK_API_KEY) {
    await pool.query("REPLACE INTO equipment_summaries (college_id, name_key, facts_hash, summary, source) VALUES (?,?,?,?,?)", [college.id, g.key, hash, text, "template"]);
  }
  return { text, source: "template" };
}

module.exports = { nameKey, slug, unslug, groups, buildBlocks, labBlocks, findBlock, matches, summaryFor };
