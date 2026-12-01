// A direct answer from the records (used by Search and the AI assistant): headline, specification cards, tables and what to check.
import { Link } from 'react-router-dom'
import { ArrowRight, Info, Lock } from 'lucide-react'
import { fmt, money } from './Charts'
import { oneOrMany } from './proofUrl'
import './answercard.css'

const show = (c, v) => (v === undefined || v === null || v === '' ? '–' : c.money ? money(v) : c.num ? fmt(v) : String(v))
const right = (c) => (c.num || c.money ? 'r' : '')

function Specs({ rows }) {
  return <table className="ans-kv"><tbody>{rows.map(([k, v], i) => <tr key={i}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table>
}

function AnswerTable({ table }) {
  return (
    <div className="ans-block">
      {table.title && <h4>{table.title}</h4>}
      <div className="ans-wrap"><table className="ans-table">
        <thead><tr>{table.columns.map((c) => <th key={c.key} className={right(c)}>{c.label}</th>)}</tr></thead>
        <tbody>{table.rows.map((r, i) => <tr key={i}>{table.columns.map((c) => <td key={c.key} className={right(c)}>{c.link && r.to ? <Link to={r.to}>{show(c, r[c.key])}</Link> : show(c, r[c.key])}</td>)}</tr>)}</tbody>
        {table.totals && <tfoot><tr>{table.columns.map((c, i) => <td key={c.key} className={right(c)}><b>{table.totals[c.key] !== undefined ? show(c, table.totals[c.key]) : i === 0 ? 'Total' : ''}</b></td>)}</tr></tfoot>}
      </table></div>
      {table.more > 0 && <p className="ans-note">{fmt(table.more)} more rows are not shown here{table.totals ? '; the totals include them' : ''}. Add a lab or department to your question to narrow it.</p>}
    </div>
  )
}

export default function AnswerCard({ answer: a }) {
  return (
    <section className={`answer ${a.type === 'denied' ? 'denied' : ''}`} aria-label="Answer">
      <h3>{a.type === 'denied' && <Lock size={16} />} {a.title}</h3>
      {a.headline && <p className="ans-headline"><span>{a.headline.label}</span><b>{a.headline.value}</b></p>}
      <p className="ans-summary">{oneOrMany(a.summary)}</p>
      {(a.cards || []).map((c, i) => (
        <div key={i} className="ans-block ans-item">
          <h4>{c.title}</h4>
          <p className="ans-note">{c.where} · {c.status}</p>
          {c.rows.length > 0 && <Specs rows={c.rows} />}
          {c.more?.length > 0 && <details><summary>More details as entered ({c.more.length})</summary><Specs rows={c.more} /></details>}
          {c.note && <p className="ans-note">{c.note}</p>}
          <Link className="ans-link" to={c.link.to}>{c.link.label} <ArrowRight size={14} /></Link>
        </div>))}
      {(a.tables || []).map((t, i) => <AnswerTable key={i} table={t} />)}
      {a.notes?.length > 0 && <ul className="ans-notes">{a.notes.map((n, i) => <li key={i}><Info size={14} /> <span>{oneOrMany(n)}</span></li>)}</ul>}
      {a.links?.length > 0 && <p className="ans-links">{a.links.map((l) => <Link key={l.to} className="ans-link" to={l.to}>{l.label} <ArrowRight size={14} /></Link>)}</p>}
      {a.aiRead && <p className="ans-note">AI helped to read your question as: {a.aiRead}. The figures come from the records.</p>}
    </section>
  )
}
