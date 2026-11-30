// "Proof of a count": one shape for every proof table, so each count on screen can be checked against its rows.
const col = (key, label, extra = {}) => ({ key, label, ...extra });
const num = (key, label) => col(key, label, { num: true });
const money = (key, label) => col(key, label, { money: true });

/** countBy: the column whose total proves the number; leave empty when the number is simply how many rows there are. */
function proofTable({ title, subtitle = "", note = "", columns, rows, countBy = null, unit = "rows" }) {
  const totals = Object.fromEntries(columns.filter((c) => c.num || c.money).map((c) => [c.key, rows.reduce((t, r) => t + (Number(r[c.key]) || 0), 0)]));
  return { title, subtitle, note, columns, rows, totals, count: countBy ? totals[countBy] || 0 : rows.length, countBy, unit };
}

/** Groups rows by a key and lets each group add up its own figures. */
function groupBy(list, keyOf, start, add) {
  const m = new Map();
  for (const item of list) { const k = keyOf(item); if (!m.has(k)) m.set(k, start(item)); add(m.get(k), item); }
  return [...m.values()];
}

module.exports = { proofTable, groupBy, col, num, money };
