// Reads a typed question: which college / department / lab it names, what is being asked (intent) and about which equipment.
// Plain rules, no AI, so the common questions always work and are understood the same way every time.
const { nameKey } = require("../../core/equipment");

// nameKey, with apostrophes closed up ("women's" = "womens") and the word "and" left out ("Oral Medicine & Radiology").
const clean = (v) => ` ${nameKey(String(v || "").replace(/['’]/g, "")).split(" ").filter((w) => w && w !== "and").join(" ")} `;
const has = (text, phrase) => text.includes(` ${phrase} `);
const cut = (text, phrase) => text.split(` ${phrase} `).join(" ");

const COLLEGE_ALIASES = {
  VWU: ["vwu", "svecw", "vishnu womens university", "vishnu women university", "womens university", "womens college"],
  VIT: ["vit", "vishnu institute of technology"],
  SVCP: ["svcp", "college of pharmacy", "pharmacy college"],
  VDC: ["vdc", "vishnu dental college", "dental college"],
  BVRC: ["bvrc", "b v raju college"],
  SBSP: ["sbsp", "seetha polytechnic"],
  BVRIT: ["bvrit", "b v raju institute of technology"],
  VIPER: ["viper"],
  BVRITH: ["bvrith", "bvrit hyderabad", "bvrit hyderabad college of engineering for women"],
  VSCH: ["vsch", "vishnu school"],
};
const DEPARTMENT_ALIASES = {
  cse: ["computer science engineering", "computer science"], ece: ["electronics communication engineering", "electronics communication"], eee: ["electrical electronics engineering", "electrical electronics"],
  it: ["information technology"], ai: ["artificial intelligence"], mech: ["mechanical engineering", "mechanical"], me: ["mechanical engineering"], civil: ["civil engineering"],
};
// Department codes that are also ordinary English words: only counted when it is clear that the department is meant.
const WORDLIKE = new Set(["it", "me", "is", "as", "ce"]);

function findColleges(text, colleges) {
  const options = [];
  for (const c of colleges) for (const p of new Set([clean(c.code).trim(), clean(c.name).trim(), ...(COLLEGE_ALIASES[c.code] || [])])) options.push({ phrase: p, code: c.code });
  const found = new Set();
  for (const o of options.sort((a, b) => b.phrase.length - a.phrase.length)) if (o.phrase && has(text, o.phrase)) { found.add(o.code); text = cut(text, o.phrase); }
  return { codes: [...found], text };
}

function labPhrases(name) {
  const key = clean(name).trim();
  const words = key.split(" ").filter(Boolean);
  const base = words.filter((w) => !["lab", "laboratory", "of"].includes(w));
  const out = new Set();
  if (words.length > 1) out.add(key);
  if (base.length) { out.add(`${base.join(" ")} lab`); out.add(`${base.join(" ")} laboratory`); }
  const initials = base.map((w) => w[0]).join("");
  if (initials.length >= 3) { out.add(initials); out.add(`${initials} lab`); }
  return [...out];
}

function findLabs(text, labs, departments) {
  const deptNames = new Set(departments.map((d) => clean(d).trim()));
  const options = [];
  for (const l of labs) for (const p of labPhrases(l.name)) if (!deptNames.has(p)) options.push({ phrase: p, id: l.id });
  const ids = new Set();
  const used = [];
  for (const o of options.sort((a, b) => b.phrase.length - a.phrase.length)) {
    if (has(text, o.phrase)) { used.push(o.phrase); ids.add(o.id); text = cut(text, o.phrase); }
    else if (used.includes(o.phrase)) ids.add(o.id); // two labs with the same name
  }
  return { ids: [...ids], text };
}

function findDepartment(text, original, departments) {
  const options = [];
  for (const d of departments) { const key = clean(d).trim(); for (const p of [key, ...(DEPARTMENT_ALIASES[key] || [])]) options.push({ phrase: p, name: d }); }
  for (const o of options.sort((a, b) => b.phrase.length - a.phrase.length)) {
    if (!o.phrase || !has(text, o.phrase)) continue;
    if (WORDLIKE.has(o.phrase)) {
      const U = o.phrase.toUpperCase();
      const clear = new RegExp(`\\b${U}\\b`).test(original) || new RegExp(`\\b${o.phrase} (dep|dept|department|branch|lab|labs)\\b|\\b(department|dept) of ${o.phrase}\\b|\\b(in|of|for) ${o.phrase}\\s*\\??$`, "i").test(original.trim());
      if (!clear) continue;
    }
    return { name: o.name, text: cut(text, o.phrase) };
  }
  return { name: null, text };
}

const CONDITION_WORDS = /\b(not working|non working|not functioning|faulty|broken|damaged|defective|out of order|under repair|need repair|needs repair|repairs?|not in use|unused|idle|working condition|condition|working)\b/;
function conditionAsked(t) {
  if (/\b(not in use|unused|idle)\b/.test(t)) return "not_in_use";
  if (/\brepairs?\b/.test(t)) return "repair";
  if (/\b(not working|non working|not functioning|faulty|broken|damaged|defective|out of order)\b/.test(t)) return "not_working";
  if (/\b(working condition|condition)\b/.test(t)) return "all";
  return "working";
}

const FILLER = new Set(("a an the of in on for and or to is are was were be do does did have has had with from by at as me my we our us it its this that these those their there here about please kindly " +
  "what which who whom where when how show list give tell find get see view display provide want need know can could would will may any all some each every both per wise " +
  "i you your am total totals overall whole entire full complete cost costs costing price prices priced investment invested spent spend expenditure amount worth rupees rs inr budget value " +
  "costliest cheapest expensive costly cheap most least highest lowest higher lower top bottom many much count counts number numbers no quantity quantities qty unit units " +
  "spec specs specification specifications configuration configurations config detail details feature features information info incharge charge coordinator coordinators person responsible manages handles looks after " +
  "where location located place placed kept lab labs laboratory laboratories department departments dept branch college colleges university campus sves institution " +
  "equipment equipments item items working not non faulty broken damaged defective repair repairs use unused idle condition functioning order under needs needed available availability there existing exist " +
  "hod hods head heads name names data record records entry entries installed present currently now today wise report summary overview").split(" "));
// Asked-about facts: dropped from the equipment name when something else is left (RAM is also an equipment of its own).
const ATTRIBUTES = new Set("processor processors ram memory storage model models make brand brands cpu disk".split(" "));
const PURCHASE = new Set("warranty vendor supplier bought purchase purchased purchasing year amc invoice funding service".split(" "));

function intentOf(t) {
  if (/\b(costliest|most expensive|most costly|highest cost|highest price|highest priced|expensive|costly)\b/.test(t)) return "costliest";
  if (/\b(cheapest|least expensive|lowest cost|lowest price|lowest priced)\b/.test(t)) return "cheapest";
  if (/\b(costs?|costing|prices?|priced|investment|invested|spent|spend|expenditure|amount|worth|rupees|rs|inr|budget|value)\b/.test(t)) return "cost";
  if (/\b(in charge|incharge|coordinators?|responsible|who (manages|handles|looks after))\b/.test(t)) return "incharge";
  if (/\b(hods?|head of|heads of)\b/.test(t)) return "hods";
  if (CONDITION_WORDS.test(t) && !/\bhow many\b.*\bworking\b(?!.*\bnot\b)/.test(t) && conditionAsked(t) !== "working") return "condition";
  if (/\b(how many|count|number of|no of|quantity|qty|total (number|no|units?|quantity))\b/.test(t)) return "count";
  if (CONDITION_WORDS.test(t)) return "condition";
  if (/\b(specs?|specifications?|configurations?|config|details?|features?|information|info)\b/.test(t)) return "spec";
  if (/\b(where|location|located|which colleges?|what colleges?|which labs?|what labs?|in which|labs? (have|has|with|having)|available)\b/.test(t)) return "where";
  return null;
}

/** context = { colleges: [{code,name}], departments: [name], labs: [{id,name}] } */
function parse(question, context) {
  const original = String(question || "").slice(0, 400);
  let text = clean(original);
  const c = findColleges(text, context.colleges); text = c.text;
  const l = findLabs(text, context.labs, context.departments); text = l.text;
  const d = findDepartment(text, original, context.departments); text = d.text;
  const top = /\btop (\d{1,2})\b/.exec(text);
  if (top) text = text.replace(top[0], " ");
  const t = text.replace(/\s+/g, " ").trim();
  const countOf = /\b(how many|number of|count of|count|no of|total)\b(?: \w+)? (labs?|laboratories|departments)\b/.exec(t);
  const words = t.split(" ").filter((w) => w && !FILLER.has(w));
  const purchase = words.filter((w) => PURCHASE.has(w));
  const subjectWords = words.filter((w) => !PURCHASE.has(w));
  const core = subjectWords.filter((w) => !ATTRIBUTES.has(w));
  return {
    original, colleges: c.codes, labIds: l.ids, department: d.name,
    intent: intentOf(t) || (purchase.length ? "spec" : null),
    condition: conditionAsked(t),
    countOf: countOf ? (countOf[2].startsWith("dep") ? "departments" : "labs") : null,
    listOf: /\b(labs|laboratories)\b/.test(t) ? "labs" : /\bdepartments\b/.test(t) ? "departments" : null,
    asksEquipment: /\b(equipments?|items?)\b/.test(t),
    top: top ? Math.min(50, Math.max(1, Number(top[1]))) : null,
    purchase: purchase.length > 0,
    subject: subjectWords.join(" "),
    shortSubject: core.length && core.length < subjectWords.length ? core.join(" ") : null,
  };
}

module.exports = { parse, clean };
