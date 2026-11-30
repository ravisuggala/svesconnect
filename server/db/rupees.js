// All money is stored in full rupees. Older records kept some amounts in lakhs; this converts them once.
// Safe to run again: the old keys are removed after conversion. The untouched originals are kept in equipment_money_backup.
const OLD = { equipment_cost_lakhs: "equipment_cost", installation_cost_lakhs: "installation_cost", total_investment_lakhs: "total_investment" };
// A "lakhs" value this large would be Rs 10 crore or more, so it was typed in rupees and is kept as it is.
const TYPED_IN_RUPEES = 1000;
const OTHER_MONEY = ["total_cost", "amc_annual_cost"];

const has = (v) => v !== undefined && v !== null && v !== "";

/** Converts one record's answers. Returns the notes describing what changed (empty if nothing had to). */
function convert(d) {
  const notes = [];
  for (const [oldKey, key] of Object.entries(OLD)) {
    if (!(oldKey in d)) continue;
    const v = Number(d[oldKey]);
    if (key === "equipment_cost" && has(d.total_cost)) d[key] = Math.round(Number(d.total_cost)); // current form: already in rupees
    else if (has(d[oldKey]) && Number.isFinite(v)) {
      const typedInRupees = v >= TYPED_IN_RUPEES;
      d[key] = Math.round(typedInRupees ? v : v * 100000);
      notes.push(`${key}: ${v} -> Rs ${d[key]}${typedInRupees ? " (was already typed in rupees)" : " (was in lakhs)"}`);
    }
    delete d[oldKey];
  }
  return notes;
}

async function convertToRupees(pool) {
  const [rows] = await pool.query(
    "SELECT e.id, e.name, e.data, e.pub_data, l.name AS lab, c.code FROM equipment e LEFT JOIN labs l ON l.id = e.lab_id LEFT JOIN colleges c ON c.id = e.college_id");
  let changed = 0;
  const small = [];
  for (const r of rows) {
    const where = `${r.code || "?"} / ${r.lab || "?"} / ${r.name} (#${r.id})`;
    const out = {};
    let notes = [];
    for (const col of ["data", "pub_data"]) {
      if (!r[col]) continue;
      const d = JSON.parse(r[col]);
      if (Object.keys(OLD).some((k) => k in d)) {
        const n = convert(d);
        if (col === "data" || !notes.length) notes = n;
        out[col] = JSON.stringify(d);
      }
      if (col === "data") for (const k of OTHER_MONEY) if (Number(d[k]) > 0 && Number(d[k]) < 100) small.push(`${where}: ${k} = Rs ${d[k]}`);
    }
    if (!Object.keys(out).length) continue;
    await pool.query("CREATE TABLE IF NOT EXISTS equipment_money_backup (equipment_id INT UNSIGNED PRIMARY KEY, data LONGTEXT NULL, pub_data LONGTEXT NULL, saved_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)");
    await pool.query("INSERT IGNORE INTO equipment_money_backup (equipment_id, data, pub_data) VALUES (?,?,?)", [r.id, r.data, r.pub_data]);
    const cols = Object.keys(out);
    await pool.query(`UPDATE equipment SET ${cols.map((c) => `${c} = ?`).join(", ")}, updated_at = updated_at WHERE id = ?`, [...cols.map((c) => out[c]), r.id]);
    changed++;
    if (notes.length) console.log(`Rupees: ${where}: ${notes.join("; ")}`);
  }
  if (changed) console.log(`Money fields moved to rupees in ${changed} record(s). Originals are kept in equipment_money_backup.`);
  if (small.length) console.log(`CHECK THESE amounts under Rs 100 (probably typed in lakhs; not changed automatically):\n  ${small.join("\n  ")}`);
}

module.exports = { convertToRupees, convert };
