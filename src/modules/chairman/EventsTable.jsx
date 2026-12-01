import { Link } from 'react-router-dom'
import { Badge } from '../../ui'
import { Grid } from './parts'
import { lc } from './shared'

export default function EventsTable({ events, showCollege }) {
  return (
    <Grid rowKey="id" rows={events} empty="No events recorded yet." columns={[
      { key: 'name', label: 'Event', render: (e) => <><Link to={`/c/${lc(e.college)}/event/${e.id}`}><b>{e.name}</b></Link><small>{[e.event_date, e.venue].filter(Boolean).join(' · ')}</small></> },
      ...(showCollege ? [{ key: 'college', label: 'College', render: (e) => <Link to={`/chairman/college/${e.college}`}>{e.college}</Link> }] : []),
      { key: 'department', label: 'Department', render: (e) => e.department || 'College level' },
      { key: 'academic_year', label: 'Academic year' },
      { key: 'status', label: 'Status', render: (e) => <Badge tone={e.status === 'published' ? 'success' : 'warning'}>{e.status === 'published' ? 'Published' : 'Not published'}</Badge> },
      { key: 'files', label: 'Files', num: true, render: (e) => (e.files ? <Link to={`/c/${lc(e.college)}/event/${e.id}`} title="Show these files">{e.files}</Link> : 0) },
    ]} />
  )
}
