// The table behind every number on the Chairman's screens.
const { proofTable, col, num, money } = require("../../core/proof");
const { CHECK_BELOW } = require("../../core/money");
const F = require("./facts");

const lc = (v) => String(v).toLowerCase();
const plural = (n, w, many) => `${n.toLocaleString("en-IN")} ${n === 1 ? w : many || `${w}s`}`;
const ROLE = { principal: "Principal", hod: "Head of Department", lab_incharge: "Lab coordinator", college_admin: "College administrator", event_coordinator: "Event coordinator", event_member: "Event team member" };
const PEOPLE = { principals: ["principal"], hods: ["hod"], coordinators: ["lab_incharge"], collegeadmins: ["college_admin"], eventpeople: ["event_coordinator", "event_member"], people: Object.keys(ROLE) };
const labUrl = (college, id) => `/c/${lc(college)}/lab-details/${id}/review`;
const collegeUrl = (code) => `/chairman/college/${code}`;

function describe(data, q) {
  const out = [q.college ? data.colleges.find((c) => c.code === q.college)?.name || q.college : "All SVES colleges"];
  if (q.dept) out.push(`Department: ${q.dept}`);
  if (q.lab) out.push(`Lab: ${data.labs.find((l) => l.id === Number(q.lab))?.name || q.lab}`);
  if (q.block) out.push(`Equipment: ${data.blocks.get(q.block)?.name || q.block}`);
  if (q.kind) out.push(q.kind);
  if (q.cat) out.push(`Category: ${q.cat}`);
  if (q.funding) out.push(`Funding: ${q.funding}`);
  if (q.year) out.push(q.year === "none" ? "Year bought not recorded" : `Bought in ${q.year}`);
  if (q.band) out.push(`Price of one unit: ${F.PRICE_BANDS.find((b) => b.key === q.band)?.label || q.band}`);
  if (q.state) out.push({ published: "Published to the public", approved: "Approved, no changes waiting", awaiting: "Awaiting HOD approval", sentback: "Sent back", drafts: "Drafts", notapproved: "Not yet approved" }[q.state] || q.state);
  out.push("latest figures as entered");
  return out.join(" · ");
}

const figureCols = [num("entries", "Entries"), num("units", "Units"), num("working", "Working"), num("notWorking", "Not working"), money("investment", "Investment")];

function chairmanProof(data, q) {
  const m = String(q.m || "entries");
  const subtitle = describe(data, q);
  const inScope = (x) => (!q.college || x.college === q.college) && (!q.dept || x.department === q.dept);

  if (PEOPLE[m]) {
    const rows = data.people.filter((p) => inScope(p) && PEOPLE[m].includes(p.role)).map((p) => ({ name: p.name, email: p.email, role: ROLE[p.role] || p.role, department: p.department || "", lab: p.labName || "", college: p.college, status: p.status === "active" ? "Active" : "Disabled", to: collegeUrl(p.college) }));
    return proofTable({ title: `Why ${plural(rows.length, "account")}?`, subtitle: subtitle.replace(" · latest figures as entered", ""), columns: [col("name", "Name"), col("email", "Email"), col("role", "Role"), col("college", "College", { link: true }), col("department", "Department"), col("lab", "Lab"), col("status", "Login")], rows, unit: "accounts" });
  }
  if (m === "events" || m === "pubevents" || m === "eventfiles") {
    const rows = data.events.filter((e) => inScope(e) && (m !== "pubevents" || e.status === "published") && (m !== "eventfiles" || e.files > 0))
      .map((e) => ({ name: e.name, college: e.college, department: e.department || "College level", year: e.academic_year || "", date: e.event_date || "", venue: e.venue || "", status: e.status === "published" ? "Published" : "Draft", files: e.files, to: `/c/${lc(e.college)}/event/${e.id}` }));
    const out = proofTable({ title: "", subtitle: subtitle.replace(" · latest figures as entered", ""), columns: [col("name", "Event", { link: true }), col("college", "College"), col("department", "Department"), col("year", "Academic year"), col("date", "Date"), col("venue", "Venue"), col("status", "Status"), num("files", "Files")], rows, countBy: m === "eventfiles" ? "files" : null, unit: m === "eventfiles" ? "files" : "events" });
    out.title = `Why ${out.count} ${m === "pubevents" ? "published events" : out.unit}?`;
    return out;
  }

  const list = F.select(data.equipment, q);
  const hasEquipmentFilter = ["lab", "block", "kind", "cat", "funding", "year", "band", "state"].some((k) => q[k]);
  const rowsFor = (groups, make) => [...groups].map(([key, es]) => { const f = F.figures(es); return { ...make(key, es), entries: f.entries, units: f.units, working: f.working, notWorking: f.notWorking, investment: f.investment }; });

  if (m === "labs" || m === "emptylabs") {
    const withEntries = F.groupBy(list, (e) => e.labId);
    const labs = data.labs.filter((l) => inScope(l) && (m === "emptylabs" ? !withEntries.has(l.id) : !hasEquipmentFilter || withEntries.has(l.id) || l.id === Number(q.lab)));
    const rows = rowsFor(new Map(labs.map((l) => [l, withEntries.get(l.id) || []])), (l) => ({ lab: l.name, college: l.college, department: l.department, coordinator: l.incharge || l.contact, location: l.location, to: labUrl(l.college, l.id) }));
    return proofTable({ title: `Why ${plural(rows.length, "lab")}${m === "emptylabs" ? " with no entries" : ""}?`, subtitle, columns: [col("lab", "Lab", { link: true }), col("college", "College"), col("department", "Department"), col("coordinator", "Coordinator / contact"), col("location", "Location"), ...(m === "emptylabs" ? [] : figureCols)], rows, unit: "labs" });
  }
  if (m === "departments") {
    const labs = hasEquipmentFilter ? [] : data.labs.filter(inScope);
    const keys = new Set([...labs, ...list].map((x) => `${x.college}|${x.department}`));
    const rows = [...keys].sort().map((k) => { const [college, department] = k.split("|"); const f = F.figures(list.filter((e) => e.college === college && e.department === department)); return { department, college, labs: labs.filter((l) => l.college === college && l.department === department).length, entries: f.entries, units: f.units, working: f.working, notWorking: f.notWorking, investment: f.investment, to: `/c/${lc(college)}/lab-details?dept=${encodeURIComponent(department)}` }; });
    return proofTable({ title: `Why ${plural(rows.length, "department")}?`, subtitle, columns: [col("department", "Department", { link: true }), col("college", "College"), ...(hasEquipmentFilter ? [] : [num("labs", "Labs")]), ...figureCols], rows, unit: "departments" });
  }
  if (m === "colleges" || m === "emptycolleges") {
    const by = F.groupBy(list, (e) => e.college);
    const colleges = data.colleges.filter((c) => (!q.college || c.code === q.college) && (m === "emptycolleges" ? !by.has(c.code) && !data.labs.some((l) => l.college === c.code) : by.has(c.code) || (!hasEquipmentFilter && data.labs.some((l) => l.college === c.code))));
    const rows = rowsFor(new Map(colleges.map((c) => [c, by.get(c.code) || []])), (c) => ({ college: c.name, code: c.code, to: collegeUrl(c.code) }));
    return proofTable({ title: `Why ${plural(rows.length, "college")}?`, subtitle, columns: [col("college", "College", { link: true }), col("code", "Code"), ...(m === "emptycolleges" ? [] : figureCols)], rows, unit: "colleges" });
  }
  if (m === "blocks" || m === "shared") {
    // "shared" = kinds of equipment found in two or more colleges (judged across all colleges)
    const everywhere = F.groupBy(data.equipment, (e) => e.block);
    const shared = (slug) => new Set(everywhere.get(slug).map((e) => e.college)).size > 1;
    const groups = new Map([...F.groupBy(list, (e) => e.block)].filter(([slug]) => m !== "shared" || shared(slug)));
    const rows = rowsFor(groups, (slug, es) => ({ block: es[0].blockName, category: es[0].category, colleges: [...new Set(es.map((e) => e.college))].join(", "), to: `/chairman/equipment/${slug}` })).sort((a, b) => b.units - a.units);
    return proofTable({ title: `Why ${plural(rows.length, "kind")} of equipment${m === "shared" ? " found in two or more colleges" : ""}?`, subtitle, columns: [col("block", "Equipment", { link: true }), col("category", "Category"), col("colleges", "Colleges"), ...figureCols], rows, unit: "kinds of equipment" });
  }

  const metric = F.METRICS[m] || F.METRICS.entries;
  let picked = metric.pick ? list.filter(metric.pick) : list;
  const single = m === "prices" && q.id;
  if (m === "prices") picked = list.filter((e) => e.price);
  const byPrice = ["prices", "priced", "highvalue", "checkcost"].includes(m);
  picked = [...picked].sort((a, b) => (byPrice ? b.price.each - a.price.each : m === "investment" ? b.cost - a.cost : a.college.localeCompare(b.college) || a.department.localeCompare(b.department) || a.lab.localeCompare(b.lab) || a.name.localeCompare(b.name)));
  const showMoney = byPrice || m === "investment" || m === "entries" || m === "units";
  const showService = m === "warranty" || m === "amc";
  const rows = picked.map((e) => ({ name: e.variant ? `${e.name} (${e.variant})` : e.name, college: e.college, department: e.department, lab: e.lab, brand: e.brand, year: e.year || "", status: e.statusLabel, units: e.units, working: e.working, repair: e.repair, notInUse: e.notInUse, notWorking: e.repair + e.notInUse, unknown: e.unknown,
    cost: e.cost || (showMoney ? "" : 0), each: e.price?.each ?? "", warrantyEnds: e.warrantyEnds || "", amcEnd: e.amcEnd, vendor: e.vendor, to: `/c/${lc(e.college)}/equipment/${e.id}` }));
  const columns = [col("name", "Equipment", { link: true }), col("college", "College"), col("department", "Department"), col("lab", "Lab"), col("brand", "Make / model"), col("status", "Status"), num("units", "Units"),
    ...(["working", "repair", "notuse", "notworking", "unknown"].includes(m) ? [num("working", "Working"), num("repair", "Need repair"), num("notInUse", "Not in use"), ...(m === "notworking" ? [num("notWorking", "Not working")] : []), ...(m === "unknown" ? [num("unknown", "Not recorded")] : [])] : []),
    ...(showService ? [col("year", "Year bought"), col("warrantyEnds", "Warranty ends"), col("amcEnd", "AMC valid until"), col("vendor", "Vendor")] : []),
    ...(showMoney ? [money("cost", "Total cost"), col("each", "Price of one unit", { money: true, noTotal: true })] : [])];
  const unit = m === "prices" ? "entries" : metric.unit;
  const out = proofTable({ title: "", subtitle, columns, rows, countBy: m === "prices" ? null : metric.countBy || null, unit });
  delete out.totals.each; // prices of one unit are never added up
  out.title = m === "investment" ? "Investment: how it adds up" : `Why ${out.count.toLocaleString("en-IN")} ${out.unit}?`;
  if (m === "investment") out.note = "Total cost of every entry that has a cost entered, including entries not yet approved by the HOD. Entries without a cost add nothing.";
  if (m === "highvalue") out.note = `High-value means the price of one unit (total cost ÷ units) is above ₹${F.HIGH_VALUE_RUPEES.toLocaleString("en-IN")}.`;
  if (m === "checkcost") out.note = `More than one unit, working out below ₹${CHECK_BELOW.toLocaleString("en-IN")} each. Check whether the price of one unit was typed instead of the total.`;
  if (single) { out.title = "Price of one unit: how it is worked out"; out.count = rows[0]?.each || 0; out.countBy = "each"; out.unit = "rupees"; out.note = "Price of one unit = total cost ÷ number of units."; }
  return out;
}

module.exports = { chairmanProof };
