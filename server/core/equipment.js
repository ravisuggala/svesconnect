// Rules shared by the pages, the dashboard and the search answers, so that they always give the same figures.
const num = (v) => Number(v) || 0;

/** An equipment name reduced to lower-case letters and digits. */
const nameKey = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 255);

/** Units of one record by condition. Old records only have one status for all their units. */
function conditionOf(d, q) {
  if (d.units_working !== undefined) { const c = d.condition || {}; return { working: num(d.units_working), repair: num(c.repair), notInUse: num(c.unused), unknown: 0 }; }
  const s = d.current_status;
  if (s === "Working") return { working: q, repair: 0, notInUse: 0, unknown: 0 };
  if (s === "Under repair" || s === "Under maintenance") return { working: 0, repair: q, notInUse: 0, unknown: 0 };
  if (s === "Down") return { working: 0, repair: 0, notInUse: q, unknown: 0 };
  return { working: 0, repair: 0, notInUse: 0, unknown: q };
}

/** Total cost of one entry (all its units), in rupees; 0 when none was entered. */
const costOf = (d) => (d.total_cost !== "" && d.total_cost !== undefined && Number.isFinite(Number(d.total_cost)) ? Number(d.total_cost) : d.equipment_cost ? Number(d.equipment_cost) : 0);

// What the public may see of a record: these sections only, and never these answers.
const PUBLIC_SECTIONS = ["basic", "technical", "template", "operations", "usage", "contact"];
const PUBLIC_HIDDEN_KEYS = new Set(["equipment_cost", "known_issues", "warranty_years", "total_cost"]);
const publicKey = (k) => !PUBLIC_HIDDEN_KEYS.has(k) && !k.endsWith("annual_operating_cost"); // department templates prefix their keys

module.exports = { nameKey, conditionOf, costOf, PUBLIC_SECTIONS, publicKey };
