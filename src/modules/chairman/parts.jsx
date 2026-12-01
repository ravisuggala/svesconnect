// Building blocks shared by the Chairman's pages. Every figure opens the table that makes it up.
import { Link, NavLink } from 'react-router-dom'
import { Download } from 'lucide-react'
import { Card, EmptyState, Skeleton } from '../../ui'
import { BarList, Columns, Donut, fmt, money } from '../../ui/Charts'
import { Count } from '../../ui/CountProof'
import { PROOF, useProof } from './shared'
import './chairman.css'

const TABS = [['/chairman', 'Overview'], ['/chairman/colleges', 'Colleges'], ['/chairman/equipment', 'Equipment'], ['/chairman/labs', 'Labs'], ['/chairman/events', 'Events'], ['/chairman/people', 'People']]

export function Page({ title, sub, state, children, actions }) {
  return (
    <div className="chm fade-up">
      <nav className="chm-tabs no-print" aria-label="Chairman sections">{TABS.map(([to, label]) => <NavLink key={to} to={to} end={to === '/chairman'} className={({ isActive }) => (isActive ? 'on' : '')}>{label}</NavLink>)}</nav>
      <header className="chm-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
        <div className="row no-print">{actions}<button type="button" className="btn btn-ghost" onClick={() => window.print()} disabled={!state.data}><Download size={15} /> Print / PDF</button></div></header>
      {state.error ? <EmptyState title="Not available">{state.error}</EmptyState> : !state.data ? <div className="chm-tiles">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} h={90} />)}</div> : children}
      {state.data && <p className="chm-basis">Figures are the latest as entered by the colleges, the same basis as the Principal’s dashboard, on {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}. Entries not yet approved by an HOD are included and counted under “Not yet approved”.</p>}
    </div>
  )
}

/** One figure that opens its proof. `f` is the figure, `m` the metric, `filters` the same filter the figure was counted with. */
export function N({ n, m, filters, money: isMoney }) {
  return <Count to={PROOF} params={{ m, ...filters }} n={n}>{isMoney ? money(n) : fmt(n)}</Count>
}

export function Tiles({ items, filters = {} }) {
  return (
    <div className="chm-tiles">{items.filter(Boolean).map((t) => (
      <Count key={t.label} to={t.to || PROOF} params={{ m: t.m, ...filters, ...t.params }} n={t.n} className="count-block">
        <div className={`chm-tile ${t.tone || ''}`}><span>{t.label}</span><b className={t.money ? 'amt' : ''}>{t.money ? money(t.n) : fmt(t.n)}</b>{t.note && <small>{t.note}</small>}</div>
      </Count>))}</div>
  )
}

/** "1 entries" reads "1 entry"; "1 AMC contracts" reads "1 AMC contract". */
const singular = (label) => label.replace(/\b(entries|labs|units|contracts)\b/, (w) => (w === 'entries' ? 'entry' : w.slice(0, -1)))

export function Attention({ t, filters = {} }) {
  const items = [
    [t.notWorking, 'notworking', 'units not working', 'bad'], [t.unknown, 'unknown', 'units with no condition recorded'], [t.awaiting, 'entries', 'entries awaiting HOD approval', 'warn', { state: 'awaiting' }], [t.sentBack, 'entries', 'entries sent back', 'warn', { state: 'sentback' }],
    [t.drafts, 'entries', 'entries still in draft', '', { state: 'drafts' }], [t.noCost, 'nocost', 'entries without a cost'], [t.checkCost, 'checkcost', 'entries with a cost to check', 'warn'], [t.warranty, 'warranty', 'entries with warranty ending this year', 'warn'], [t.amc, 'amc', 'AMC contracts ending within 90 days', 'warn'], [t.emptyLabs, 'emptylabs', 'labs with no equipment entered'],
  ].filter(([n]) => n > 0)
  return (
    <Card className="chm-card"><h2>Needs attention</h2>
      {!items.length ? <p className="muted">Nothing needs attention right now.</p> : <ul className="chm-attention">{items.map(([n, m, label, tone, extra]) => <li key={label} className={tone || ''}><N n={n} m={m} filters={{ ...filters, ...extra }} /> <span>{n === 1 ? singular(label) : label}</span></li>)}</ul>}
    </Card>
  )
}

export const Section = ({ title, note, children, wide }) => <Card className={`chm-card ${wide ? 'wide' : ''}`}><h2>{title}</h2>{note && <p className="muted chm-note">{note}</p>}{children}</Card>

/** columns: [{ key, label, num, render }] */
export function Grid({ columns, rows, rowKey, empty = 'Nothing recorded yet.', foot }) {
  if (!rows.length) return <p className="muted">{empty}</p>
  return (
    <div className="chm-wrap"><table className="chm-table">
      <thead><tr>{columns.map((c) => <th key={c.key} className={c.num ? 'r' : ''}>{c.label}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r[rowKey]}>{columns.map((c) => <td key={c.key} className={c.num ? 'r' : ''}>{c.render ? c.render(r) : r[c.key] || '–'}</td>)}</tr>)}</tbody>
      {foot && <tfoot><tr>{columns.map((c) => <td key={c.key} className={c.num ? 'r' : ''}>{foot[c.key] ?? ''}</td>)}</tr></tfoot>}
    </table></div>
  )
}

export function ChartCards({ charts, totals: t, filters = {} }) {
  const open = useProof()
  const condition = [
    { label: 'Working', value: t.working, color: 'var(--c-accent)', pick: 'working' }, { label: 'Needs repair', value: t.repair, color: 'var(--c-secondary-brand)', pick: 'repair' },
    { label: 'Not in use', value: t.notInUse, color: 'var(--c-error)', pick: 'notuse' }, { label: 'Not recorded', value: t.unknown, color: 'var(--c-border)', pick: 'unknown' },
  ]
  return (
    <>
      <Section title="Condition of units"><Donut parts={condition} center={fmt(t.units)} sub="units" onPick={(p) => open({ m: p.pick, ...filters }, p.value)} /></Section>
      <Section title="Units by category"><BarList data={charts.categories.map((c) => ({ label: c.label, value: c.units }))} onPick={(d) => open({ m: 'units', ...filters, cat: d.label }, d.value)} /></Section>
      <Section title="Units by year bought"><Columns data={charts.boughtPerYear.map((c) => ({ label: c.label === 'none' ? 'Not given' : c.label, value: c.units, year: c.label }))} onPick={(d) => open({ m: 'units', ...filters, year: d.year }, d.value)} /></Section>
      <Section title="Entries by price of one unit" note="Price of one unit = total cost ÷ units."><div className="chm-bars"><BarList data={charts.priceBands.map((b) => ({ key: b.key, label: b.label, value: b.entries }))} onPick={(d) => open({ m: 'prices', ...filters, band: d.key }, d.value)} /></div></Section>
      <Section title="Entries by funding source"><BarList data={charts.funding.map((c) => ({ label: c.label, value: c.entries }))} onPick={(d) => open({ m: 'entries', ...filters, funding: d.label }, d.value)} /></Section>
      <Section title="Costliest equipment (price of one unit)" wide><div className="chm-costliest"><BarList data={charts.costliest.map((c) => ({ key: c.id, label: c.label, value: c.value }))} format={(d) => money(d.value)} empty="No costs entered yet" onPick={(d) => open({ m: 'prices', ...filters, id: d.key }, d.value)} /></div></Section>
    </>
  )
}

/** One block per kind of equipment, naming every college that has it. */
export function BlockCards({ blocks, college }) {
  if (!blocks.length) return <p className="muted">No equipment matches.</p>
  return (
    <div className="chm-blocks">{blocks.map((b) => {
      const f = { block: b.slug, college }
      return (
        <article key={b.slug} className="chm-block">
          <h3><Link to={`/chairman/equipment/${b.slug}`}>{b.name}</Link>{b.shared && <span className="chm-shared">In 2+ colleges</span>}</h3>
          <p className="muted">{b.category}{Object.keys(b.kinds).length > 1 ? ` · ${Object.entries(b.kinds).map(([k, v]) => `${fmt(v)} ${k.toLowerCase()}`).join(', ')}` : ''}</p>
          <p className="chm-figs"><span><N n={b.units} m="units" filters={f} /> units</span><span><N n={b.working} m="working" filters={f} /> working</span><span><N n={b.labs} m="labs" filters={f} /> labs</span></p>
          <ul className="chm-colleges">{b.colleges.map((c) => <li key={c.code}><Link to={`/chairman/equipment/${b.slug}#${c.code}`} title={`${c.name}: see labs`}>{c.name}</Link><span><N n={c.units} m="units" filters={{ block: b.slug, college: c.code }} /> units</span></li>)}</ul>
          <p className="chm-money">Investment: <N n={b.investment} m="investment" filters={f} money /></p>
          <Link className="chm-more" to={`/chairman/equipment/${b.slug}`}>Department and lab details →</Link>
        </article>)
    })}</div>
  )
}
