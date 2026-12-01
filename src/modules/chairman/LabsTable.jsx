import { Link } from 'react-router-dom'
import { Grid } from './parts'
import { figureColumns } from './figures'
import { lc } from './shared'

export default function LabsTable({ labs, showCollege }) {
  return (
    <Grid rowKey="id" rows={labs} empty="No labs yet." columns={[
      { key: 'name', label: 'Lab', render: (l) => <><Link to={`/c/${lc(l.college)}/lab-details/${l.id}/review`}><b>{l.name}</b></Link><small>{l.location || 'Location not recorded'}</small></> },
      ...(showCollege ? [{ key: 'college', label: 'College', render: (l) => <Link to={`/chairman/college/${l.college}`}>{l.college}</Link> }] : []),
      { key: 'department', label: 'Department' },
      { key: 'incharge', label: 'Coordinator', render: (l) => (l.incharge ? <>{l.incharge}<small>{l.email}</small></> : l.contact ? <>{l.contact}<small>contact in equipment records</small></> : 'Not assigned') },
      ...figureColumns((l) => ({ college: l.college, lab: l.id })),
    ]} />
  )
}
