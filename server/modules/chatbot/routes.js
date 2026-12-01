// AI assistant: the same direct answers as the Search page (see ../search/answer.js), written out as a chat.
// Facts and figures always come from the records. When there is no direct answer it offers the records that match all the words.
const express = require("express");
const { rateLimit, requireRole } = require("../../core/middleware");
const groq = require("../../core/groq");
const index = require("../search/index");
const { answer } = require("../search/answer");
const { scopeFor } = require("../search/routes");

const router = express.Router();

router.get("/ingest", async (req, res) => {
  try { res.send(`Search index rebuilt (${await index.refresh()} items)`); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// For the central administrator: is the AI help (for unusual wording) connected, and if not, why not.
router.get("/ai-status", requireRole("admin"), rateLimit({ max: 10 }), async (req, res) => res.json(await groq.check()));

router.post("/chat", rateLimit({ max: 30 }), async (req, res) => {
  const { question, scope: want } = req.body || {};
  if (!question || !String(question).trim()) return res.status(400).json({ error: "Question required" });
  try {
    const scope = await scopeFor(req, want === "public");
    const text = String(question).slice(0, 400);
    res.set("Cache-Control", "no-store");
    const base = { scope: { mode: scope.mode === "public" ? "public" : "mine", label: scope.label } };
    const direct = await answer(text, scope);
    if (direct) return res.json({ ...base, answer: direct.summary, card: direct, sources: [] });
    const { results } = await index.search(text, scope, 5);
    if (!results.length) return res.json({ ...base, answer: `I do not have that information in: ${scope.label}.`, sources: [] });
    res.json({ ...base, answer: "I do not have a direct answer to that. These records match your words:", sources: results.map((e) => index.present(e, scope)) });
  } catch (err) {
    console.error("Chat error:", err.message);
    res.status(500).json({ error: "Chat failed" });
  }
});

module.exports = { router };
