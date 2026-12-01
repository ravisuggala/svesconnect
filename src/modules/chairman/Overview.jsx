import { Link } from 'react-router-dom'
import { Bot, Search } from 'lucide-react'
import { BarList, Stacked, fmt } from '../../ui/Charts'
import { Attention, BlockCards, ChartCards, Grid, N, Page, Section, Tiles } from './parts'
import { figureColumns, mainTiles } from './figures'
import { useData, useProof } from './shared'

const collegeColumns = [
  { key: 'name', label: 'College', render: (c) => <><Link to={`/chairman/college/${c.code}`}><b>{c.name}</b></Link><small>{c.code} · {c.city}{c.entries ? '' : ' · no equipment entered yet'}</small></> },
  { key: 'departments', label: 'Departments', num: true, render: (c) => <N n={c.departments} m="departments" filters={{ college: c.code }} /> },
  { key: 'labs', label: 'Labs', num: true, render: (c) => <N n={c.labs} m="labs" filters={{ college: c.code }} /> },
  ...figureColumns((c) => ({ college: c.code })),
  { key: 'events', label: 'Events', num: true, render: (c) => <N n={c.events} m="events" filters={{ college: c.code }} /> },
]
const footOf = (t) => ({
  name: 'All colleges', departments: <N n={t.departments} m="departments" />, labs: <N n={t.labs} m="labs" />, entries: <N n={t.entries} m="entries" />, units: <N n={t.units} m="units" />, working: <N n={t.working} m="working" />,
  notWorking: <N n={t.notWorking} m="notworking" />, notApproved: <N n={t.notApproved} m="entries" filters={{ state: 'notapproved' }} />, investment: <N n={t.investment} m="investment" money />, events: <N n={t.events} m="events" />,
})

export function Overview() {
  const state = useData('/chairman/overview')
  const open = useProof()
  const d = state.data
  const t = d?.totals
  const withData = d?.colleges.filter((c) => c.entries) || [] // colleges to draw in the charts
  return (
    <Page title="Chairman’s overview" sub="Sri Vishnu Educational Society: every college together" state={state}
      actions={<><Link className="btn btn-ghost" to="/search"><Search size={15} /> Search</Link><Link className="btn btn-ghost" to="/assistant"><Bot size={15} /> Ask a question</Link></>}>
      {d && <>
        <Tiles items={mainTiles(t, [{ label: 'Colleges with records', n: t.collegesWithData, m: 'colleges' }])} />
        <Tiles items={[
          t.collegesWithoutData > 0 && { label: 'Colleges with no records', n: t.collegesWithoutData, m: 'emptycolleges' },
          { label: 'Kinds of equipment', n: t.blocks, m: 'blocks' }, { label: 'Common to 2+ colleges', n: t.shared, m: 'shared' },
          { label: 'Published to public', n: t.published, m: 'entries', params: { state: 'published' } }, { label: 'Not yet approved', n: t.notApproved, m: 'entries', params: { state: 'notapproved' } },
          { label: 'Events', n: t.events, m: 'events' }, { label: 'Published events', n: t.publishedEvents, m: 'pubevents' },
          { label: 'HODs', n: t.hods, m: 'hods' }, { label: 'Lab coordinators', n: t.coordinators, m: 'coordinators' },
        ]} />
        <Attention t={t} />
        <Section title="College-wise" note="Select a college for its departments, labs and equipment. Every number opens the records behind it."><Grid columns={collegeColumns} rows={d.colleges} rowKey="code" foot={footOf(t)} /></Section>
        <div className="chm-charts">
          <Section title="Investment by college"><div className="chm-bars"><BarList data={withData.map((c) => ({ key: c.code, label: c.code, value: c.investment })).sort((a, b) => b.value - a.value)} format={(x) => `₹ ${fmt(x.value)}`} onPick={(x) => open({ m: 'investment', college: x.key }, x.value)} /></div></Section>
          <Section title="Units by college"><BarList data={withData.map((c) => ({ key: c.code, label: c.code, value: c.units })).sort((a, b) => b.value - a.value)} onPick={(x) => open({ m: 'units', college: x.key }, x.value)} /></Section>
          <Section title="Approval progress by college" wide><Stacked rows={withData.map((c) => ({ label: c.code, approved: c.approved, awaiting: c.awaiting, other: c.drafts + c.sentBack }))}
            parts={[{ key: 'approved', label: 'Approved', color: 'var(--c-accent)' }, { key: 'awaiting', label: 'Awaiting HOD', color: 'var(--c-secondary-brand)' }, { key: 'other', label: 'Draft or sent back', color: 'var(--c-border)' }]}
            onPick={(r) => open({ m: 'entries', college: r.label }, r.approved + r.awaiting + r.other)} /></Section>
          <ChartCards charts={d.charts} totals={t} />
        </div>
        <Section title="Equipment common to two or more colleges" note="Each block names every college that has it.">
          {d.shared.length ? <><BlockCards blocks={d.shared} /><p><Link to="/chairman/equipment?shared=1">All {fmt(t.shared)} common kinds of equipment →</Link></p></> : <p className="muted">No kind of equipment is recorded in more than one college yet.</p>}
        </Section>
      </>}
    </Page>
  )
}

export function Colleges() {
  const state = useData('/chairman/overview')
  const d = state.data
  return (
    <Page title="Colleges" sub="Each college’s own information" state={state}>
      {d && <>
        <Section title="All colleges compared"><Grid columns={collegeColumns} rows={d.colleges} rowKey="code" foot={footOf(d.totals)} /></Section>
        <div className="chm-blocks">{d.colleges.map((c) => (
          <article key={c.code} className="chm-block">
            <h3><Link to={`/chairman/college/${c.code}`}>{c.name}</Link></h3>
            <p className="muted">{c.code} · {c.city}</p>
            {c.principal && <p>Principal: {c.principal.name}<br /><span className="muted">{c.principal.email}</span></p>}
            {c.entries ? <p className="chm-figs"><span><N n={c.labs} m="labs" filters={{ college: c.code }} /> labs</span><span><N n={c.units} m="units" filters={{ college: c.code }} /> units</span><span><N n={c.investment} m="investment" filters={{ college: c.code }} money /></span></p> : <p className="muted">No equipment entered yet.</p>}
            <Link className="chm-more" to={`/chairman/college/${c.code}`}>Open this college →</Link>
          </article>))}</div>
      </>}
    </Page>
  )
}
