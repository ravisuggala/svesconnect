// The one place that talks to the Groq model for search answers. The key comes only from the GROK_API_KEY setting.
const axios = require("axios");

const model = () => process.env.GROQ_MODEL || "llama-3.1-8b-instant";
const configured = () => !!process.env.GROK_API_KEY;

async function call(system, user, max, json) {
  const r = await axios.post("https://api.groq.com/openai/v1/chat/completions",
    { model: model(), messages: [{ role: "system", content: system }, { role: "user", content: user }], temperature: 0, max_tokens: max, ...(json ? { response_format: { type: "json_object" } } : {}) },
    { headers: { Authorization: `Bearer ${process.env.GROK_API_KEY}`, "Content-Type": "application/json" }, timeout: 15000 });
  return String(r.data.choices?.[0]?.message?.content || "").trim();
}

// A short reason that is safe to show to the central administrator (it never contains the key).
const reasonOf = (err) => {
  const msg = String(err.response?.data?.error?.message || err.code || err.message || "unknown error").replace(/gsk_[A-Za-z0-9]+/g, "[key]").slice(0, 240);
  return err.response ? `Groq answered ${err.response.status}: ${msg}` : `Groq could not be reached: ${msg}`;
};

/** A JSON object from the model, or null when there is no key or the call fails. */
async function askJson(system, user, max = 200) {
  if (!configured()) return null;
  try { return JSON.parse((await call(system, user, max, true)).replace(/^```(?:json)?|```$/g, "")); }
  catch (err) { console.error("Groq error:", reasonOf(err)); return null; }
}

let last = null;
/** Is the AI help really working? Checked with a tiny request, remembered for a minute. */
async function check() {
  if (!configured()) return { state: "missing", model: model() };
  if (last && Date.now() - last.at < 60000) return last.value;
  let value;
  try { await call("Reply with the single word OK.", "OK?", 5, false); value = { state: "ok", model: model() }; }
  catch (err) { value = { state: "failing", model: model(), reason: reasonOf(err) }; }
  last = { at: Date.now(), value };
  return value;
}

module.exports = { askJson, check, configured };
