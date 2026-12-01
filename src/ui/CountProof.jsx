// Every count on screen can open its proof: <Count> is the link, <ProofPage> is the table that shows how the number is made up.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Download, TriangleAlert } from 'lucide-react'
import { EmptyState, Skeleton } from './index'
import { fmt, money } from './Charts'
import { api } from '../core/api'
import { oneOrMany, proofUrl } from './proofUrl'
import './countproof.css'

/** A clickable count. `n` is the number shown: the proof page checks its table against it. A zero is not clickable unless `zero` is set. */
export function Count({ to, params, n, children, className = '', zero = false }) {
  if (!zero && !Number(n)) return <>{children}</>
  return <Link to={proofUrl(to, params, n)} className={`count-link ${className}`} title="Show how this number is made up" onClick={(e) => e.stopPropagation()}>{children}</Link>
}

const show = (c, v) => (v === undefined || v === null || v === '' ? '–' : c.money ? money(v) : c.num ? fmt(v) : String(v))

/** kind: 'public' | 'college' | 'admin' | 'chairman' decides which data the signed-in (or public) viewer gets. */
export function ProofPage({ kind }) {
  const { college } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const [state, setState] = useState({ key: '', data: null, error: '' })
  const query = new URLSearchParams(params)
  const expected = query.get('n')
  query.delete('n')
  const path = `${kind === 'public' ? '/public/proof' : kind === 'admin' ? '/admin/proof' : kind === 'chairman' ? '/chairman/proof' : `/c/${college}/proof`}?${query}`
  useEffect(() => {
    let on = true
    api(path).then((data) => on && setState({ key: path, data, error: '' })).catch((e) => on && setState({ key: path, data: null, error: e.message }))
    return () => { on = false }
  }, [path])
  const d = state.key === path ? state.data : null
  const error = state.key === path ? state.error : ''
  const same = d && (expected === null || Math.round(Number(expected)) === Math.round(d.count))
  const say = (v) => (d.unit === 'rupees' ? money(v) : oneOrMany(`${fmt(v)} ${d.unit}`))
  return (
    <div className={`proofpage fade-up ${kind === 'public' ? 'container' : ''}`}>
      <div className="row no-print"><button className="btn btn-ghost" onClick={() => nav(-1)}><ArrowLeft size={14} /> Back</button><span className="spacer" /><button className="btn btn-primary" onClick={() => window.print()} disabled={!d}><Download size={16} /> Download PDF / Print</button></div>
      {error ? <EmptyState title="Not available">{error}</EmptyState> : !d ? <Skeleton h={300} /> : (
        <>
          <h1>{oneOrMany(d.title)}</h1>
          <p className="muted">{d.subtitle} · {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <p className={`proof-check ${same ? 'ok' : 'bad'}`} role="status">{same
            ? <><CheckCircle2 size={18} /> This table adds up to <b>{say(d.count)}</b>{expected !== null && ', the same as the count you clicked'}.</>
            : <><TriangleAlert size={18} /> The count you clicked was <b>{say(Number(expected))}</b>, but the records now add up to <b>{say(d.count)}</b>. The records may have changed: go back and refresh.</>}</p>
          {d.note && <p className="muted">{d.note}</p>}
          {!d.rows.length ? <EmptyState title="No records">Nothing makes up this count now.</EmptyState> : (
            <div className="proof-wrap"><table className="proof-rows">
              <thead><tr><th className="r">#</th>{d.columns.map((c) => <th key={c.key} className={c.num || c.money ? 'r' : ''}>{c.label}</th>)}</tr></thead>
              <tbody>{d.rows.map((r, i) => <tr key={i}><td className="r muted">{i + 1}</td>{d.columns.map((c) => <td key={c.key} className={c.num || c.money ? 'r' : ''}>{c.link && r.to ? <Link to={r.to}>{show(c, r[c.key])}</Link> : show(c, r[c.key])}</td>)}</tr>)}</tbody>
              <tfoot><tr><td /><td><b>Total: {fmt(d.rows.length)} row{d.rows.length === 1 ? '' : 's'}</b></td>{d.columns.slice(1).map((c) => <td key={c.key} className={`${c.num || c.money ? 'r' : ''} ${c.key === d.countBy ? 'proven' : ''}`}>{d.totals[c.key] !== undefined && c.key !== 'labs' ? <b>{show(c, d.totals[c.key])}</b> : ''}</td>)}</tr></tfoot>
            </table></div>)}
        </>)}
    </div>
  )
}
