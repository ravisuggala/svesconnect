/** "1 labs" reads as "1 lab" ("1 published entries" as "1 published entry"). */
export const oneOrMany = (text) => String(text).replace(/(^|\s)1 ((?:[a-z-]+ ){0,2}?)(entries|units|labs|accounts|files|events|departments|blocks|colleges|photos|folders|contributors)(?=\W|$)/g, (_, a, b, w) => `${a}1 ${b}${w === 'entries' ? 'entry' : w.slice(0, -1)}`)

/** Address of the proof page for one count. Empty parameters are left out. */
export const proofUrl = (to, params, n) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''))
  q.set('n', String(Math.round(Number(n) || 0)))
  return `${to}?${q}`
}
