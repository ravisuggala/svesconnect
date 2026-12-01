const express = require("express");
const pool = require("../../db/pool");
const { rateLimit } = require("../../core/middleware");
const index = require("./index");
const { answer } = require("./answer");

const router = express.Router();

// Who is asking decides what they can search: the public sees published items only; HOD their department; Principal their college.
async function scopeFor(req, wantPublic) {
  const pub = { mode: "public", label: "All published SVES labs", signedIn: !!req.user };
  if (wantPublic || !req.user) return pub;
  const [[u]] = await pool.query("SELECT u.id, u.role, u.college_id, u.department, u.lab_id, u.must_change_password, c.code, c.name AS college FROM users u JOIN colleges c ON c.id = u.college_id WHERE u.id = ? AND u.status = 'active'", [req.user.id]);
  if (!u || u.must_change_password) return { ...pub, signedIn: false };
  const role = u.role;
  if (u.role === "admin" || u.role === "chairman") return { mode: "all", role, label: "All SVES colleges (including pending records)" };
  if (u.role === "principal" || u.role === "college_admin") return { mode: "college", role, collegeId: u.college_id, label: `${u.college}, all departments` };
  // An HOD without a department or a coordinator without a lab sees nothing of their own (never the whole college).
  if (u.role === "hod") return { mode: "college", role, collegeId: u.college_id, department: u.department || "__none__", label: `${u.code}, ${u.department || "no"} department` };
  if (u.role === "lab_incharge") return { mode: "college", role, collegeId: u.college_id, labId: u.lab_id || -1, label: `${u.code}, your lab` };
  return pub;
}

// GET /api/search?q=...&scope=public|mine
router.get("/", rateLimit({ max: 60 }), async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 300);
  if (q.length < 2) return res.status(400).json({ error: "Type at least two characters." });
  try {
    const scope = await scopeFor(req, req.query.scope === "public");
    // A direct answer when the question can be answered from the records; otherwise the matching departments, labs and equipment.
    const direct = await answer(q, scope).catch((err) => { console.error("answer:", err.message); return null; });
    const r = direct ? { mode: index.mode(), results: [] } : await index.search(q, scope, 12);
    res.set("Cache-Control", "no-store");
    res.json({ query: q, scope: { mode: scope.mode === "public" ? "public" : "mine", label: scope.label }, searchMode: r.mode, answer: direct, results: r.results.map((e) => index.present(e, scope)) });
  } catch (err) { console.error("search:", err.message); res.status(500).json({ error: "Search failed." }); }
});

router.get("/status", (req, res) => res.json({ entries: index.size(), mode: index.mode() }));

module.exports = { router, scopeFor };
