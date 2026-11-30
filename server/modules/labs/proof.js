// Proof tables for the lab/equipment counts. Each one uses the same rules as the screen that shows the count.
const pool = require("../../db/pool");
const { proofTable, groupBy, col, num, money } = require("../../core/proof");
const { findTemplate, HIGH_VALUE_RUPEES } = require("./formSpec");
const summary = require("./summary");
const { unitPrice, PRICE_BANDS, bandOf, needsCostCheck, CHECK_BELOW } = require("../../core/money");

const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const typeLabel = (key) => findTemplate(key)?.label || "Other";

// ---------- public: published records only, grouped with the same blocks the public pages use ----------
async function publicEntries(college) {
  const blocks = await summary.groups(college.id);
  const out = [];
  for (const b of blocks) for (const d of b.departments) for (const l of d.labs) for (const e of l.entries)
    out.push({ ...e, block: b.name, blockSlug: b.slug, category: b.category, department: d.department, lab: l.lab, labId: l.labId, notWorking: e.working === null ? 0 : Math.max(0, e.units - e.working), workingUnits: e.working || 0 });
  return { blocks, entries: out };
}

async function publicProof(college, q) {
  const m = String(q.m || "entries");
  const { blocks, entries } = await publicEntries(college);
  let list = entries;
  const filters = [college.name, "Published (HOD-approved) records"];
  if (q.dept) { list = list.filter((e) => e.department === q.dept); filters.push(`Department: ${q.dept}`); }
  if (q.lab) { list = list.filter((e) => e.labId === Number(q.lab)); filters.push(`Lab: ${list[0]?.lab || q.lab}`); }
  if (q.block) { const b = summary.findBlock(blocks, q.block); list = list.filter((e) => b && e.blockSlug === b.slug); filters.push(`Equipment: ${b?.name || q.block}`); }
  if (q.kind) { list = list.filter((e) => e.subtype === q.kind); filters.push(q.kind); }
  if (q.cat) { list = list.filter((e) => e.category === q.cat); filters.push(`Category: ${q.cat}`); }
  if (summary.nameKey(q.q)) { const keep = new Set(blocks.filter((b) => summary.matches(b, q.q)).map((b) => b.slug)); list = list.filter((e) => keep.has(e.blockSlug)); filters.push(`Search: ${q.q}`); }
  const subtitle = filters.join(" · ");
  const code = college.code.toLowerCase();
  const addUp = (g, e) => { g.entries++; g.units += e.units; g.working += e.workingUnits; g.notWorking += e.notWorking; g.labIds.add(e.labId); };
  const blank = (extra) => ({ ...extra, entries: 0, units: 0, working: 0, notWorking: 0, labIds: new Set() });
  const tail = [num("entries", "Entries"), num("units", "Units"), num("working", "Working units"), num("notWorking", "Not working")];
  const done = (rows) => rows.map(({ labIds, ...r }) => ({ ...r, labs: labIds.size }));

  if (m === "labs") {
    const rows = done(groupBy(list, (e) => e.labId, (e) => blank({ department: e.department, lab: e.lab, to: `/explore/lab/${e.labId}` }), addUp)).sort((a, b) => a.department.localeCompare(b.department) || a.lab.localeCompare(b.lab));
    return proofTable({ title: `Why ${plural(rows.length, "lab")}?`, subtitle, columns: [col("lab", "Lab", { link: true }), col("department", "Department"), ...tail], rows, unit: "labs" });
  }
  if (m === "departments") {
    const rows = done(groupBy(list, (e) => e.department, (e) => blank({ department: e.department, to: `/explore/c/${code}/d/${encodeURIComponent(e.department)}` }), addUp)).sort((a, b) => a.department.localeCompare(b.department));
    return proofTable({ title: `Why ${plural(rows.length, "department")}?`, subtitle, columns: [col("department", "Department", { link: true }), num("labs", "Labs"), ...tail], rows, unit: "departments" });
  }
  if (m === "blocks") {
    const rows = done(groupBy(list, (e) => e.blockSlug, (e) => blank({ block: e.block, category: e.category, to: `/explore/c/${code}/equipment/${e.blockSlug}` }), addUp)).sort((a, b) => b.units - a.units);
    return proofTable({ title: `Why ${plural(rows.length, "block")}?`, subtitle, columns: [col("block", "Block", { link: true }), col("category", "Category"), num("labs", "Labs"), ...tail], rows, unit: "blocks" });
  }
  const pick = m === "working" ? (e) => e.workingUnits > 0 : m === "notworking" ? (e) => e.notWorking > 0 : () => true;
  const rows = list.filter(pick).sort((a, b) => a.department.localeCompare(b.department) || a.lab.localeCompare(b.lab) || a.name.localeCompare(b.name))
    .map((e) => ({ name: e.name, block: e.block, department: e.department, lab: e.lab, brand: e.brand, entries: 1, units: e.units, working: e.working === null ? "" : e.working, notWorking: e.notWorking, to: `/explore/equipment/${e.equipmentId}` }));
  const columns = [col("name", "Name as entered", { link: true }), col("block", "Block"), col("department", "Department"), col("lab", "Lab"), col("brand", "Make / model"), num("units", "Units"), num("working", "Working units"), num("notWorking", "Not working")];
  const countBy = { units: "units", working: "working", notworking: "notWorking" }[m] || null;
  const out = proofTable({ title: "", subtitle, columns, rows, countBy, unit: { units: "units", working: "working units", notworking: "units not working" }[m] || "entries" });
  out.title = `Why ${out.count} ${out.unit}?`;
  return out;
}

// ---------- internal: what the HOD (own department), Principal and administrators see ----------
const WARRANTY_YEAR = () => new Date().getFullYear();
const STATES = {
  published: ["published entries", (r) => r.published],
  awaiting: ["entries awaiting HOD approval", (r) => r.status === "submitted"],
  sentback: ["entries sent back", (r) => r.status === "rejected"],
  drafts: ["draft entries", (r) => r.status === "draft"],
  fully: ["fully working published entries", (r) => r.published && r.pub.current_status === "Working"],
  problem: ["published entries with a problem", (r) => r.published && r.pub.current_status && r.pub.current_status !== "Working"],
  highvalue: ["high-value published entries", (r) => r.published && (unitPrice(r.pub)?.each || 0) > HIGH_VALUE_RUPEES],
  warranty: ["entries with warranty ending this year", (r) => Number(r.draft.year_bought) && Number(r.draft.warranty_years) && Number(r.draft.year_bought) + Number(r.draft.warranty_years) === WARRANTY_YEAR()],
};
const STATUS_LABEL = { draft: "Draft", submitted: "Awaiting HOD", rejected: "Sent back", approved: "Published" };

async function collegeProof(college, scope, q) {
  const m = String(q.m || "entries");
  const [labs] = await pool.query(`SELECT l.id, l.department, l.name, u.name AS coordinator FROM labs l LEFT JOIN users u ON u.id = l.incharge_user_id WHERE ${scope.where} ORDER BY l.department, l.name`, scope.params);
  const [raw] = await pool.query(`SELECT e.id, e.name, e.template_key, e.status, e.data, e.pub_data, l.id AS lab_id, l.name AS lab_name, l.department FROM equipment e JOIN labs l ON l.id = e.lab_id WHERE ${scope.where} ORDER BY l.department, l.name, e.name`, scope.params);
  let items = raw.map((r) => ({ id: r.id, name: r.name, status: r.status, published: !!r.pub_data, department: r.department, lab: r.lab_name, labId: r.lab_id, type: typeLabel(r.template_key), pub: r.pub_data ? JSON.parse(r.pub_data) : {}, draft: r.data ? JSON.parse(r.data) : {} }));
  let labList = labs;
  const filters = [college.name];
  if (q.dept) { items = items.filter((r) => r.department === q.dept); labList = labList.filter((l) => l.department === q.dept); filters.push(`Department: ${q.dept}`); }
  if (q.lab) { items = items.filter((r) => r.labId === Number(q.lab)); labList = labList.filter((l) => l.id === Number(q.lab)); filters.push(`Lab: ${labList[0]?.name || q.lab}`); }
  if (q.type) { items = items.filter((r) => r.type === q.type); filters.push(`Type: ${q.type}`); }
  const subtitle = () => filters.join(" · ");
  const code = college.code.toLowerCase();
  const labRow = (l) => {
    const mine = items.filter((r) => r.labId === l.id);
    return { lab: l.name, department: l.department, coordinator: l.coordinator || "", entries: mine.length, published: mine.filter(STATES.published[1]).length, awaiting: mine.filter(STATES.awaiting[1]).length, to: `/c/${code}/lab-details/${l.id}/review` };
  };
  const statusCols = [num("entries", "Entries"), num("published", "Published"), num("awaiting", "Awaiting HOD")];

  if (m === "labs") return proofTable({ title: `Why ${plural(labList.length, "lab")}?`, subtitle: subtitle(), columns: [col("lab", "Lab", { link: true }), col("department", "Department"), col("coordinator", "Coordinator"), ...statusCols], rows: labList.map(labRow), unit: "labs" });
  if (m === "departments") {
    const names = [...new Set([...labList.map((l) => l.department), ...items.map((r) => r.department)])].sort();
    const rows = names.map((d) => { const rs = labList.filter((l) => l.department === d).map(labRow); return { department: d, labs: rs.length, entries: rs.reduce((t, r) => t + r.entries, 0), published: rs.reduce((t, r) => t + r.published, 0), awaiting: rs.reduce((t, r) => t + r.awaiting, 0), to: `/c/${code}/lab-details?dept=${encodeURIComponent(d)}` }; });
    return proofTable({ title: `Why ${plural(rows.length, "department")}?`, subtitle: subtitle(), columns: [col("department", "Department", { link: true }), num("labs", "Labs"), ...statusCols], rows, unit: "departments" });
  }
  // The dashboard's price charts (they use the working copy, like the other dashboard figures).
  if (["prices", "checkcost", "nocost"].includes(m)) {
    let list = items.map((r) => ({ ...r, price: unitPrice(r.draft) }));
    const band = PRICE_BANDS.find((b) => b.key === q.band);
    if (m === "nocost") list = list.filter((r) => !r.price);
    else list = list.filter((r) => r.price).sort((a, b) => b.price.each - a.price.each || a.name.localeCompare(b.name));
    if (m === "checkcost") list = list.filter((r) => needsCostCheck(r.price));
    if (m === "prices" && band) { list = list.filter((r) => bandOf(r.price.each).key === band.key); filters.push(`Price of one unit: ${band.label}`); }
    const single = m === "prices" && q.id;
    if (single) list = list.filter((r) => r.id === Number(q.id));
    const rows = list.map((r) => ({ name: r.name, department: r.department, lab: r.lab, status: STATUS_LABEL[r.status] || r.status, units: r.price ? r.price.units : Math.max(1, Math.floor(Number(r.draft.quantity) || 1)), ...(r.price ? { total: r.price.total, each: r.price.each } : {}), to: `/c/${code}/equipment/${r.id}` }));
    const columns = [col("name", "Equipment", { link: true }), col("department", "Department"), col("lab", "Lab"), col("status", "Status"), num("units", "Units"), ...(m === "nocost" ? [] : [money("total", "Total cost"), col("each", "Price of one unit", { money: true, noTotal: true })])];
    const out = proofTable({ title: "", subtitle: subtitle(), columns, rows, unit: m === "checkcost" ? "entries with a cost to check" : m === "nocost" ? "entries without a cost" : "entries" });
    delete out.totals.each; // prices of one unit are never added up
    out.title = `Why ${out.count} ${out.unit}?`;
    out.note = "Price of one unit = total cost ÷ number of units.";
    if (m === "checkcost") out.note += ` These have more than one unit and work out below ₹${CHECK_BELOW.toLocaleString("en-IN")} each. Check whether the price of one unit was typed instead of the total. Some cheap items are correct. Nothing is changed automatically.`;
    if (single) { out.title = "Price of one unit: how it is worked out"; out.count = rows[0]?.each || 0; out.countBy = "each"; out.unit = "rupees"; }
    return out;
  }

  const state = STATES[q.state] ? q.state : m === "investment" ? "published" : "";
  if (state) { items = items.filter(STATES[state][1]); }
  const investment = m === "investment";
  if (investment) items = items.filter((r) => Number(r.pub.equipment_cost) > 0);
  const withCost = investment || state === "highvalue";
  const rows = items.map((r) => ({ name: r.name, type: r.type, department: r.department, lab: r.lab, status: r.published && r.status !== "approved" ? "Published, changes pending" : STATUS_LABEL[r.status] || r.status,
    units: Math.max(1, Math.floor(Number((r.published && state !== "awaiting" ? r.pub : r.draft).quantity) || 1)), ...(withCost ? { cost: Number(r.pub.equipment_cost) || 0 } : {}), ...(state === "highvalue" ? { each: unitPrice(r.pub).each } : {}), to: `/c/${code}/equipment/${r.id}` }));
  const columns = [col("name", "Equipment", { link: true }), col("type", "Type"), col("department", "Department"), col("lab", "Lab"), col("status", "Status"), num("units", "Units"), ...(withCost ? [money("cost", state === "highvalue" ? "Total cost" : "Cost")] : []), ...(state === "highvalue" ? [col("each", "Price of one unit", { money: true, noTotal: true })] : [])];
  const out = proofTable({ title: "", subtitle: subtitle(), columns, rows, countBy: investment ? "cost" : null, unit: investment ? "rupees" : state ? STATES[state][0] : "entries" });
  out.title = investment ? `Investment: how it adds up` : `Why ${out.count} ${out.unit}?`;
  if (investment) out.note = "Published records that have a cost entered. Records without a cost add nothing.";
  if (state === "highvalue") out.note = `High-value means the price of one unit (total cost ÷ units) is above ₹${HIGH_VALUE_RUPEES.toLocaleString("en-IN")}.`;
  return out;
}

module.exports = { publicProof, collegeProof };
