// All labs, all events and all people of every college.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../ui'
import { fmt } from '../../ui/Charts'
import { Grid, Page, Section, Tiles } from './parts'
import LabsTable from './LabsTable'
import EventsTable from './EventsTable'
import { useData } from './shared'

const CollegeSelect = ({ colleges, value, onChange }) => <select className="select" value={value} onChange={(e) => onChange(e.target.value)} aria-label="College"><option value="">All colleges</option>{colleges.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select>

export function Labs() {
  const state = useData('/chairman/labs')
  const [college, setCollege] = useState('')
  const [dept, setDept] = useState('')
  const [q, setQ] = useState('')
  const d = state.data
  const inCollege = (d?.labs || []).filter((l) => !college || l.college === college)
  const departments = [...new Set(inCollege.map((l) => l.department))].sort()
  const shown = inCollege.filter((l) => (!dept || l.department === dept) && (!q || `${l.name} ${l.department} ${l.incharge} ${l.contact} ${l.location}`.toLowerCase().includes(q.toLowerCase())))
  const groups = [...new Set(shown.map((l) => l.college))]
  return (
    <Page title="Labs" sub="Every lab, college by college" state={state}>
      {d && <>
        <div className="chm-filters no-print">
          <CollegeSelect colleges={d.colleges} value={college} onChange={(v) => { setCollege(v); setDept('') }} />
          <select className="select" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department"><option value="">All departments</option>{departments.map((x) => <option key={x}>{x}</option>)}</select>
          <input className="input" placeholder="Search lab, coordinator or room" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search labs" />
        </div>
        <p className="muted" style={{ margin: 0 }}>Showing {fmt(shown.length)} of {fmt(d.labs.length)} labs.</p>
        {!shown.length && <p className="muted">No labs match.</p>}
        {groups.map((code) => <Section key={code} title={`${d.colleges.find((c) => c.code === code)?.name} (${fmt(shown.filter((l) => l.college === code).length)} labs)`}><LabsTable labs={shown.filter((l) => l.college === code)} /></Section>)}
      </>}
    </Page>
  )
}

export function Events() {
  const state = useData('/chairman/events')
  const [college, setCollege] = useState('')
  const d = state.data
  const shown = (d?.events || []).filter((e) => !college || e.college === college)
  const f = { college }
  return (
    <Page title="Events" sub="Events and projects of every college" state={state}>
      {d && <>
        <div className="chm-filters no-print"><CollegeSelect colleges={d.colleges} value={college} onChange={setCollege} /></div>
        <Tiles filters={f} items={[{ label: 'Events', n: shown.length, m: 'events' }, { label: 'Published', n: shown.filter((e) => e.status === 'published').length, m: 'pubevents' }, { label: 'Files', n: shown.reduce((t, e) => t + e.files, 0), m: 'eventfiles' }]} />
        <Section title="All events" note="Open an event to view and download its files."><EventsTable events={shown} showCollege /></Section>
      </>}
    </Page>
  )
}

const ROLE = { principal: 'Principal', college_admin: 'College administrator', hod: 'Head of Department', lab_incharge: 'Lab coordinator', event_coordinator: 'Event coordinator', event_member: 'Event team member' }
const ORDER = Object.keys(ROLE)

export function People() {
  const state = useData('/chairman/people')
  const [college, setCollege] = useState('')
  const [role, setRole] = useState('')
  const [q, setQ] = useState('')
  const d = state.data
  const inCollege = (d?.people || []).filter((p) => !college || p.college === college)
  const shown = inCollege.filter((p) => (!role || p.role === role) && (!q || `${p.name} ${p.email} ${p.department || ''} ${p.labName || ''}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => a.college.localeCompare(b.college) || ORDER.indexOf(a.role) - ORDER.indexOf(b.role))
  const count = (...roles) => inCollege.filter((p) => roles.includes(p.role)).length
  return (
    <Page title="People" sub="Who is responsible, college by college" state={state}>
      {d && <>
        <div className="chm-filters no-print">
          <CollegeSelect colleges={d.colleges} value={college} onChange={setCollege} />
          <select className="select" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role"><option value="">All roles</option>{ORDER.map((r) => <option key={r} value={r}>{ROLE[r]}</option>)}</select>
          <input className="input" placeholder="Search name, email or department" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" />
        </div>
        <Tiles filters={{ college }} items={[{ label: 'Principals', n: count('principal'), m: 'principals' }, { label: 'HODs', n: count('hod'), m: 'hods' }, { label: 'Lab coordinators', n: count('lab_incharge'), m: 'coordinators' }, { label: 'College admins', n: count('college_admin'), m: 'collegeadmins' }, { label: 'Event logins', n: count('event_coordinator', 'event_member'), m: 'eventpeople' }]} />
        <Section title={`Accounts (${fmt(shown.length)})`}>
          <Grid rowKey="id" rows={shown} empty="No one matches." columns={[
            { key: 'name', label: 'Name' }, { key: 'email', label: 'Email', render: (p) => <a href={`mailto:${p.email}`}>{p.email}</a> }, { key: 'role', label: 'Role', render: (p) => ROLE[p.role] || p.role },
            { key: 'college', label: 'College', render: (p) => <Link to={`/chairman/college/${p.college}`}>{p.college}</Link> }, { key: 'department', label: 'Department' }, { key: 'labName', label: 'Lab' },
            { key: 'status', label: 'Login', render: (p) => <Badge tone={p.status === 'active' ? 'success' : 'error'}>{p.status === 'active' ? 'Active' : 'Disabled'}</Badge> },
          ]} />
        </Section>
      </>}
    </Page>
  )
}
