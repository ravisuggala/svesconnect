// Price of ONE unit = total cost of the entry / number of units. Used by the price charts, their proof tables and "high-value",
// so they always agree. All amounts are full rupees. Investment totals stay the sum of total costs.
const has = (v) => v !== undefined && v !== null && v !== "";

/** { total, units, each } for one record's answers, or null when no cost was entered. Records without a unit count are one unit. */
function unitPrice(d) {
  const total = has(d.total_cost) && Number.isFinite(Number(d.total_cost)) ? Number(d.total_cost) : Number(d.equipment_cost) || 0;
  if (!(total > 0)) return null;
  const units = Math.max(1, Math.floor(Number(d.quantity) || 1));
  return { total, units, each: Math.round(total / units) };
}

const PRICE_BANDS = [
  { key: "b1", label: "Up to ₹50,000", max: 50000 },
  { key: "b2", label: "₹50,001 to ₹1,50,000", max: 150000 },
  { key: "b3", label: "₹1,50,001 to ₹5,00,000", max: 500000 },
  { key: "b4", label: "₹5,00,001 to ₹10,00,000", max: 1000000 },
  { key: "b5", label: "Above ₹10,00,000", max: Infinity },
];
const bandOf = (each) => PRICE_BANDS.find((b) => each <= b.max);

// Several units whose price of one works out very low: often the price of ONE unit was typed in the total-cost box.
const CHECK_BELOW = 1000;
const needsCostCheck = (p) => !!p && p.units > 1 && p.each < CHECK_BELOW;

module.exports = { unitPrice, PRICE_BANDS, bandOf, needsCostCheck, CHECK_BELOW };
