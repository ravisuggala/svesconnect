// Proof tables for the administrator console counts. `scope` is the college id of a college administrator (null = central: all colleges).
const pool = require("../../db/pool");
const { proofTable, col, num } = require("../../core/proof");

const ROLE = { admin: "Central administrator", chairman: "Chairman (view only)", college_admin: "College administrator", principal: "Principal", hod: "Head of Department", lab_incharge: "Lab in-charge", event_coordinator: "Event coordinator", event_member: "Event member" };
const STATUS = { draft: "Draft", submitted: "Awaiting HOD", rejected: "Sent back", approved: "Published" };
const low = (c) => String(c).toLowerCase();

async function adminProof(scope, q) {
  const m = String(q.m || "colleges");
  const [colleges] = await pool.query("SELECT id, code, name, city FROM colleges WHERE is_central = 0 AND (? IS NULL OR id = ?) ORDER BY sort_order", [scope, scope]);
  const one = q.college ? colleges.find((c) => c.code === String(q.college).toUpperCase()) : null;
  if (q.college && !one) return null; // a college outside the caller's scope
  const ids = (one ? [one] : colleges).map((c) => c.id);
  if (!ids.length) return null;
  const subtitle = [one ? one.name : scope ? colleges[0].name : "All colleges"];
  const done = (extra) => proofTable({ subtitle: subtitle.join(" · "), ...extra });
  const why = (n, w) => `Why ${n} ${w}?`;

  if (m === "colleges") {
    const rows = (one ? [one] : colleges).map((c) => ({ college: c.name, code: c.code, city: c.city || "", to: `/explore/c/${low(c.code)}` }));
    return done({ title: why(rows.length, "colleges"), columns: [col("college", "College", { link: true }), col("code", "Code"), col("city", "City")], rows, unit: "colleges" });
  }
  if (m === "users") {
    // Same set as the console figure: accounts that belong to the listed colleges. Passwords are never read.
    const [us] = await pool.query(`SELECT u.name, u.email, u.role, u.department, u.status, c.code FROM users u JOIN colleges c ON c.id = u.college_id WHERE u.college_id IN (?)${q.state === "disabled" ? " AND u.status = 'disabled'" : ""} ORDER BY c.sort_order, FIELD(u.role,'college_admin','principal','hod','lab_incharge','event_coordinator','event_member'), u.department, u.email`, [ids]);
    const rows = us.map((u) => ({ name: u.name || "", email: u.email, role: ROLE[u.role] || u.role, department: u.department || "", college: u.code, status: u.status === "active" ? "Active" : "Disabled" }));
    const what = q.state === "disabled" ? "disabled accounts" : "accounts";
    return done({ title: why(rows.length, what), columns: [col("name", "Name"), col("email", "Email"), col("role", "Role"), col("department", "Department"), col("college", "College"), col("status", "Login")], rows, unit: what });
  }
  if (m === "labs") {
    const [labs] = await pool.query(`SELECT l.id, l.name, l.department, c.code, u.email, COUNT(e.id) AS entries, SUM(e.pub_data IS NOT NULL) AS published FROM labs l JOIN colleges c ON c.id = l.college_id LEFT JOIN users u ON u.id = l.incharge_user_id LEFT JOIN equipment e ON e.lab_id = l.id WHERE l.college_id IN (?) GROUP BY l.id, c.code, u.email, c.sort_order ORDER BY c.sort_order, l.department, l.name`, [ids]);
    const rows = labs.map((l) => ({ lab: l.name, department: l.department, college: l.code, coordinator: l.email || "", entries: Number(l.entries) || 0, published: Number(l.published) || 0, to: `/c/${low(l.code)}/lab-details/${l.id}` }));
    return done({ title: why(rows.length, "labs"), columns: [col("lab", "Lab", { link: true }), col("department", "Department"), col("college", "College"), col("coordinator", "Coordinator"), num("entries", "Entries"), num("published", "Published")], rows, unit: "labs" });
  }
  if (m === "entries") {
    const extra = q.state === "awaiting" ? " AND e.status = 'submitted'" : q.state === "published" ? " AND e.pub_data IS NOT NULL" : "";
    const lab = q.lab ? " AND l.id = ?" : "";
    const [eq] = await pool.query(`SELECT e.id, e.name, e.status, (e.pub_data IS NOT NULL) AS pub, l.name AS lab, l.department, c.code FROM equipment e JOIN colleges c ON c.id = e.college_id LEFT JOIN labs l ON l.id = e.lab_id WHERE e.college_id IN (?)${extra}${lab} ORDER BY c.sort_order, l.department, l.name, e.name`, q.lab ? [ids, Number(q.lab)] : [ids]);
    if (q.lab && eq[0]) subtitle.push(`Lab: ${eq[0].lab}`);
    const rows = eq.map((e) => ({ name: e.name, lab: e.lab || "", department: e.department || "", college: e.code, status: e.pub && e.status !== "approved" ? "Published, changes pending" : STATUS[e.status] || e.status, to: `/c/${low(e.code)}/equipment/${e.id}` }));
    const what = q.state === "awaiting" ? "entries awaiting HOD approval" : q.state === "published" ? "published entries" : "equipment entries";
    return done({ title: why(rows.length, what), columns: [col("name", "Equipment", { link: true }), col("lab", "Lab"), col("department", "Department"), col("college", "College"), col("status", "Status")], rows, unit: what });
  }
  if (m === "events") {
    const [ev] = await pool.query(`SELECT e.id, e.name, e.department, e.academic_year, e.status, c.code, (SELECT COUNT(*) FROM event_files f WHERE f.event_id = e.id) AS files FROM events e JOIN colleges c ON c.id = e.college_id WHERE e.college_id IN (?)${q.state === "published" ? " AND e.status = 'published'" : ""} ORDER BY c.sort_order, e.academic_year DESC, e.name`, [ids]);
    const rows = ev.map((e) => ({ event: e.name, college: e.code, department: e.department || "College level", year: e.academic_year || "", status: e.status === "published" ? "Published" : "Not published", files: Number(e.files) || 0, to: `/c/${low(e.code)}/event/${e.id}` }));
    const what = q.state === "published" ? "published events" : "events";
    return done({ title: why(rows.length, what), columns: [col("event", "Event", { link: true }), col("college", "College"), col("department", "Department"), col("year", "Year"), col("status", "Status"), num("files", "Files")], rows, unit: what });
  }
  if (m === "files") {
    const one_ = q.event ? " AND ev.id = ?" : "";
    const [fs] = await pool.query(`SELECT f.title, f.original_name, f.folder, f.is_public, ev.id AS event_id, ev.name AS event, c.code FROM event_files f JOIN events ev ON ev.id = f.event_id JOIN colleges c ON c.id = ev.college_id WHERE ev.college_id IN (?)${one_}${q.state === "public" ? " AND f.is_public = 1" : ""} ORDER BY c.sort_order, ev.name, f.folder, f.title`, q.event ? [ids, Number(q.event)] : [ids]);
    const rows = fs.map((f) => ({ file: f.title || f.original_name, folder: f.folder, event: f.event, college: f.code, visibility: f.is_public ? "Public" : "Team only", to: `/c/${low(f.code)}/event/${f.event_id}` }));
    const what = q.state === "public" ? "public files" : "event files";
    return done({ title: why(rows.length, what), columns: [col("file", "File", { link: true }), col("folder", "Folder"), col("event", "Event"), col("college", "College"), col("visibility", "Visibility")], rows, unit: what });
  }
  return null;
}

module.exports = { adminProof };
