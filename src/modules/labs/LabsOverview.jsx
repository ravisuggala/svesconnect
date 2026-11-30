import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ExternalLink, FlaskConical, LayoutGrid, List } from 'lucide-react'
import { Badge, Button, Card, EmptyState, Skeleton, Table, useToast } from '../../ui'
import { useAuth } from '../../core/auth'
import { api } from '../../core/api'
import SearchBox from '../search/SearchBox'
import { money } from '../../ui/Charts'
import { Count } from '../../ui/CountProof'

const Counts = ({ l, to }) => {
  const badge = (state, n, tone, text) => <Count to={to} params={{ m: 'entries', lab: l.id, state }} n={n}><Badge tone={tone}>{text}</Badge></Count>
  return <div className="counts">{badge('published', l.approved, 'success', `${l.approved} published`)}{l.submitted > 0 && badge('awaiting', l.submitted, 'warning', `${l.submitted} awaiting HOD`)}{l.rejected > 0 && badge('sentback', l.rejected, 'error', `${l.rejected} sent back`)}{l.draft > 0 && badge('drafts', l.draft, '', `${l.draft} draft${l.draft > 1 ? 's' : ''}`)}</div>
}
const Stat = ({ label, value }) => <Card style={{ padding: 'var(--s-4)' }}><div className="muted" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em' }}>{label}</div><div style={{ font: `800 ${String(value).startsWith('₹') ? '1.35rem' : '1.8rem'} var(--f-head)`, color: 'var(--c-primary)', whiteSpace: 'nowrap' }}>{value}</div></Card>

/** HOD / Principal / Admin: common information + every lab, department-wise or lab-wise, with links to the published pages and AI search. */
export default function LabsOverview() {
  const { college } = useParams()
  const { user } = useAuth()
  const toast = useToast()
  const [params] = useSearchParams()
  const [labs, setLabs] = useState(null)
  const [overview, setOverview] = useState(null)
  const [view, setView] = useState('dept')
  const [dept, setDept] = useState(params.get('dept') || '')
  const [q, setQ] = useState('')
  useEffect(() => {
    api(`/c/${college}/labs`).then((r) => setLabs(r.labs)).catch((e) => toast(e.message, 'error'))
    api(`/c/${college}/overview`).then(setOverview).catch(() => {})
  }, [college, toast])

  const departments = useMemo(() => [...new Set((labs || []).map((l) => l.department))], [labs])
  const shown = useMemo(() => (labs || []).filter((l) => (!dept || l.department === dept) && (!q || `${l.name} ${l.department} ${l.coordinator || ''}`.toLowerCase().includes(q.toLowerCase()))), [labs, dept, q])
  const byDept = shown.reduce((m, l) => ((m[l.department] ||= []).push(l), m), {})
  const isHod = user.role === 'hod'
  const pubDept = (d) => `/explore/c/${college}/d/${encodeURIComponent(d)}`
  const ov = overview?.totals
  const proofTo = `/c/${college}/proof`
  const tile = (label, value, params, shown = value) => <Count to={proofTo} params={params} n={value} className="count-block"><Stat label={label} value={shown} /></Count>
  const cellCount = (n, params, shown = n) => <Count to={proofTo} params={params} n={n}>{shown}</Count>

  const columns = [
    { key: 'department', label: 'Department' },
    { key: 'name', label: 'Lab', render: (l) => <b>{l.name}</b> },
    { key: 'coordinator', label: 'Coordinator', render: (l) => (l.coordinator ? <>{l.coordinator}<br /><span className="muted" style={{ fontSize: 12 }}>{l.coordinatorEmail}</span></> : '') },
    { key: 'loc', label: 'Location', render: (l) => [l.building, l.room].filter(Boolean).join(' · ') || '—' },
    { key: 'counts', label: 'Equipment', render: (l) => <Counts l={l} to={proofTo} /> },
    { key: 'go', label: '', render: (l) => <span className="row" style={{ gap: 10, flexWrap: 'nowrap' }}><Link to={`/c/${college}/lab-details/${l.id}`}>Open</Link>{l.approved > 0 && <Link to={`/explore/lab/${l.id}`} title="Published page"><ExternalLink size={14} /></Link>}</span> },
  ]

  return (
    <div className="fade-up">
      <div className="row" style={{ flexWrap: 'wrap' }}><h2 style={{ margin: 0 }}>Labs & equipment</h2><span className="spacer" /><Button as={Link} variant="ghost" size="sm" to={`/c/${college}/report/labs`}>Lab configuration report</Button><Button as={Link} variant="ghost" size="sm" to={`/c/${college}/report/equipment`}>Equipment-wise report</Button></div>
      <p className="muted">{isHod ? <>Your department&apos;s labs. Records awaiting <b>your approval</b> are highlighted.</> : 'Every lab of the college, department-wise or lab-wise. Open a lab for all its equipment and full details.'}</p>

      {ov && (
        <section style={{ margin: 'var(--s-4) 0' }}>
          <div className="grid cols-4">
            {tile('Departments', ov.departments, { m: 'departments' })}{tile('Labs', ov.labs, { m: 'labs' })}{tile('Published entries', ov.published, { m: 'entries', state: 'published' })}{tile('Awaiting HOD', ov.awaiting, { m: 'entries', state: 'awaiting' })}
            {tile('Fully working entries', ov.working, { m: 'entries', state: 'fully' })}{tile('Entries with a problem', ov.notWorking, { m: 'entries', state: 'problem' })}{tile('Investment', ov.investment, { m: 'investment' }, money(ov.investment))}
          </div>
          {overview.departments.length > 0 && (
            <div style={{ marginTop: 'var(--s-4)' }}>
              <Table pageSize={10} rows={overview.departments.map((d) => ({ ...d, id: d.department }))} columns={[
                { key: 'department', label: 'Department', render: (d) => <b>{d.department}</b> },
                { key: 'labs', label: 'Labs', render: (d) => cellCount(d.labs, { m: 'labs', dept: d.department }) },
                { key: 'published', label: 'Published', render: (d) => cellCount(d.published, { m: 'entries', state: 'published', dept: d.department }) },
                { key: 'awaiting', label: 'Awaiting HOD', render: (d) => cellCount(d.awaiting, { m: 'entries', state: 'awaiting', dept: d.department }) },
                { key: 'working', label: 'Fully working', render: (d) => cellCount(d.working, { m: 'entries', state: 'fully', dept: d.department }) },
                { key: 'notWorking', label: 'With a problem', render: (d) => cellCount(d.notWorking, { m: 'entries', state: 'problem', dept: d.department }) },
                { key: 'highValue', label: 'High-value', render: (d) => cellCount(d.highValue, { m: 'entries', state: 'highvalue', dept: d.department }) },
                { key: 'investment', label: 'Investment', render: (d) => cellCount(d.investment, { m: 'investment', dept: d.department }, money(d.investment)) },
                { key: 'pub', label: '', render: (d) => d.published > 0 && <Link to={pubDept(d.department)} className="row"><ExternalLink size={14} /> Public page</Link> },
              ]} />
            </div>)}
          {overview.types.length > 0 && <div className="counts" style={{ marginTop: 'var(--s-3)' }}>{overview.types.slice(0, 8).map((t) => <Count key={t.label} to={proofTo} params={{ m: 'entries', state: 'published', type: t.label }} n={t.count}><Badge tone="primary">{t.label}: {t.count}</Badge></Count>)}</div>}
        </section>)}

      <Card style={{ margin: 'var(--s-4) 0' }}>
        <h3 style={{ marginBottom: 'var(--s-3)' }}>AI search in your {user.role === 'hod' ? 'department' : 'college'}</h3>
        <SearchBox placeholder="Ask about any lab or equipment… e.g. “which labs have oscilloscopes?”" />
      </Card>

      {labs && labs.length > 0 && (
        <div className="row" style={{ margin: 'var(--s-4) 0' }}>
          <Button variant={view === 'dept' ? 'primary' : 'ghost'} size="sm" onClick={() => setView('dept')}><LayoutGrid size={14} /> Department-wise</Button>
          <Button variant={view === 'labs' ? 'primary' : 'ghost'} size="sm" onClick={() => setView('labs')}><List size={14} /> Lab-wise</Button>
          {departments.length > 1 && <select className="select" style={{ width: 'auto', minHeight: 34 }} value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department"><option value="">All departments</option>{departments.map((d) => <option key={d}>{d}</option>)}</select>}
          <input className="input" style={{ width: 220, minHeight: 34 }} placeholder="Filter labs / coordinators" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter" />
        </div>)}
      {!labs && <div className="grid cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} h={120} />)}</div>}
      {labs && !labs.length && <EmptyState title="No labs yet" icon={FlaskConical}>Labs appear here when lab coordinators are created.</EmptyState>}
      {labs && labs.length > 0 && !shown.length && <EmptyState title="No labs match" icon={FlaskConical}>Try another department or filter.</EmptyState>}
      {view === 'labs' && shown.length > 0 && <Table columns={columns} rows={shown} pageSize={15} />}
      {view === 'dept' && Object.keys(byDept).map((d) => (
        <section key={d} style={{ marginTop: 'var(--s-5)' }}>
          <h3 style={{ color: 'var(--c-primary)' }}>{d} <span className="muted" style={{ fontWeight: 400, fontSize: 14 }}>· {dept || q ? `${byDept[d].length} labs` : <Count to={proofTo} params={{ m: 'labs', dept: d }} n={byDept[d].length}>{byDept[d].length} labs</Count>}</span>
            {byDept[d].some((l) => l.approved > 0) && <Link to={pubDept(d)} style={{ fontSize: 14, fontWeight: 600, marginLeft: 12 }}>Department page <ExternalLink size={12} /></Link>}</h3>
          <div className="grid cols-3">{byDept[d].map((l) => (
            <Card hover key={l.id} className="labcard" style={isHod && l.submitted ? { borderColor: 'var(--c-secondary)' } : undefined}>
              <h3>{l.name}</h3><span className="muted">{[l.building, l.room].filter(Boolean).join(' · ') || 'Location not set'}</span>
              {l.coordinator && <div className="muted" style={{ fontSize: 13 }}>Coordinator: {l.coordinator}</div>}
              <Counts l={l} to={proofTo} />
              {isHod && l.submitted > 0 && <p style={{ color: 'var(--c-secondary)', fontWeight: 700 }}><Count to={proofTo} params={{ m: 'entries', state: 'awaiting', lab: l.id }} n={l.submitted}>{l.submitted} waiting for your approval</Count></p>}
              <span className="row" style={{ gap: 14 }}><Link to={`/c/${college}/lab-details/${l.id}/review`}>{isHod ? 'Review & approve' : 'Open lab'}</Link>{l.approved > 0 && <Link to={`/explore/lab/${l.id}`} className="row"><ExternalLink size={13} /> Published page</Link>}</span>
            </Card>))}</div>
        </section>))}
    </div>
  )
}
