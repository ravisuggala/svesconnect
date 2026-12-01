import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, FileText } from 'lucide-react'
import { Badge, Table, useToast } from '../../ui'
import { api } from '../../core/api'
import { useAuth } from '../../core/auth'
import { STATUS } from './spec'

export default function LabDetail() {
  const { college, labId } = useParams()
  const toast = useToast()
  const { user } = useAuth()
  const [r, setR] = useState(null)
  useEffect(() => { api(`/c/${college}/labs/${labId}`).then(setR).catch((e) => toast(e.message, 'error')) }, [college, labId, toast])
  const columns = [
    { key: 'name', label: 'Equipment', render: (e) => <Link to={`/c/${college}/equipment/${e.id}`}><b>{e.name}</b></Link> },
    { key: 'type', label: 'Type', render: (e) => r.templates.find((t) => t.key === e.templateKey)?.label },
    { key: 'status', label: 'Status', render: (e) => <Badge tone={STATUS[e.status].tone}>{STATUS[e.status].label}</Badge> },
    { key: 'updatedAt', label: 'Updated', render: (e) => new Date(e.updatedAt).toLocaleDateString() },
  ]
  return (
    <div className="fade-up">
      <Link to={`/c/${college}/lab-details`} className="row"><ArrowLeft size={14} /> All labs</Link>
      <div className="row" style={{ marginTop: 'var(--s-3)' }}><h2 style={{ margin: 0 }}>{r?.lab.name || 'Lab'}</h2><span className="spacer" /><Link to={`/c/${college}/lab-details/${labId}/review`} className="btn btn-primary">{user.role === 'chairman' || user.role === 'principal' ? 'All details together' : 'Review & approve'}</Link><Link to={`/c/${college}/lab-details/${labId}/record`} className="btn btn-ghost"><FileText size={14} /> Lab record (PDF)</Link></div>
      {r && <p className="muted">{r.lab.department}{r.lab.description ? ` · ${r.lab.description}` : ''}</p>}
      <Table columns={columns} rows={r?.equipment || []} loading={!r} />
    </div>
  )
}
