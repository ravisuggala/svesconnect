import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fmt } from '../../ui/Charts'
import { Attention, BlockCards, ChartCards, Grid, N, Page, Section, Tiles } from './parts'
import { figureColumns, mainTiles } from './figures'
import LabsTable from './LabsTable'
import EventsTable from './EventsTable'
import { lc, useData } from './shared'

/** One college: its departments, every lab inside it, its equipment, events and people. */
export default function College() {
  const { code } = useParams()
  const state = useData(`/chairman/college/${code}`)
  const [q, setQ] = useState('')
  const d = state.data
  const t = d?.totals
  const f = { college: d?.college.code }
  const blocks = d ? d.blocks.filter((b) => !q || `${b.name} ${b.category} ${b.names.join(' ')}`.toLowerCase().includes(q.toLowerCase())) : []
  const base = `/c/${lc(code)}`
  return (
    <Page title={d?.college.name || 'College'} sub={d ? [d.college.code, d.college.city, d.college.principal && `Principal: ${d.college.principal.name} (${d.college.principal.email})`].filter(Boolean).join(' · ') : ''} state={state}
      actions={<><Link className="btn btn-ghost" to={`${base}/dashboard`}>Dashboard</Link><Link className="btn btn-ghost" to={`${base}/lab-details`}>Labs &amp; equipment</Link><Link className="btn btn-ghost" to={`${base}/report/labs`}>Lab report</Link></>}>
      {d && (!t.entries && !t.labs && !t.events ? <Section title="No records yet"><p className="muted">This college has not entered any labs, equipment or events yet.</p><p><N n={t.principals + t.hods + t.coordinators + t.collegeAdmins} m="people" filters={f} /> login accounts exist.</p></Section> : <>
        <Tiles filters={f} items={mainTiles(t)} />
        <Tiles filters={f} items={[
          { label: 'Kinds of equipment', n: t.blocks, m: 'blocks' }, { label: 'Published to public', n: t.published, m: 'entries', params: { state: 'published' } }, { label: 'Not yet approved', n: t.notApproved, m: 'entries', params: { state: 'notapproved' } },
          { label: 'Events', n: t.events, m: 'events' }, { label: 'HODs', n: t.hods, m: 'hods' }, { label: 'Lab coordinators', n: t.coordinators, m: 'coordinators' },
        ]} />
        <Attention t={t} filters={f} />
        <Section title="Department-wise">
          <Grid rowKey="department" rows={d.departments} columns={[
            { key: 'department', label: 'Department', render: (r) => <><Link to={`${base}/lab-details?dept=${encodeURIComponent(r.department)}`}><b>{r.department}</b></Link>{r.hods.map((h) => <small key={h.email}>HOD: {h.name} ({h.email})</small>)}</> },
            { key: 'labs', label: 'Labs', num: true, render: (r) => <N n={r.labs} m="labs" filters={{ ...f, dept: r.department }} /> },
            ...figureColumns((r) => ({ ...f, dept: r.department })),
            { key: 'events', label: 'Events', num: true, render: (r) => <N n={r.events} m="events" filters={{ ...f, dept: r.department }} /> },
          ]} />
        </Section>
        <Section title="Lab-wise" note="Select a lab for all its equipment and full details, including uploaded documents."><LabsTable labs={d.labs} /></Section>
        {t.entries > 0 && <div className="chm-charts"><ChartCards charts={d.charts} totals={t} filters={f} /></div>}
        <Section title={`Equipment-wise (${fmt(d.blocks.length)} kinds)`} note="Open a block for its departments, labs and each entry.">
          <div className="chm-filters no-print" style={{ marginBottom: 12 }}><input className="input" placeholder="Filter equipment" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter equipment" /></div>
          <BlockCards blocks={blocks} college={d.college.code} />
        </Section>
        <Section title="Events"><EventsTable events={d.events} /></Section>
      </>)}
    </Page>
  )
}
