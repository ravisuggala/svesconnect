import { Fragment, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ChevronRight, Download, FlaskConical, Search } from 'lucide-react'
import { Badge, Card, EmptyState, Skeleton } from '../../ui'
import { api } from '../../core/api'
import EquipmentSections from './EquipmentSections'
import './labs.css'
import { Count } from '../../ui/CountProof'

const useLoad = (path) => {
  const [s, setS] = useState({ data: null, error: '' })
  useEffect(() => { let on = true; api(path).then((data) => on && setS({ data, error: '' })).catch((e) => on && setS({ data: null, error: e.message })); return () => { on = false } }, [path])
  return s
}
const Page = ({ children, className = '' }) => <div className={`container fade-up ${className}`} style={{ paddingTop: 'var(--s-6)', minHeight: '60vh' }}>{children}</div>
const Back = ({ to, children }) => <Link to={to} className="row no-print" style={{ marginBottom: 'var(--s-3)' }}><ArrowLeft size={14} /> {children}</Link>
const Err = ({ error }) => <EmptyState title="Not available" icon={FlaskConical}>{error}</EmptyState>
const units = (n) => `${n} unit${n === 1 ? '' : 's'}`
// A count inside one equipment block.
const C = ({ code, slug, m, n, dept, kind, children }) => <Count to="/explore/proof" params={{ m, college: code.toUpperCase(), block: slug, dept, kind }} n={n}>{children}</Count>

/** Public: every published equipment of one college, one card per kind of equipment (all departments and labs together). */
export function CollegeEquipment() {
  const { code } = useParams()
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [debounced, setDebounced] = useState('')
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 250); return () => clearTimeout(t) }, [q])
  const { data, error } = useLoad(`/public/colleges/${code}/equipment?q=${encodeURIComponent(debounced)}&type=${encodeURIComponent(type)}`)
  return (
    <Page>
      <Back to={`/explore/c/${code}`}>{data ? data.college.name : 'Back'}</Back>
      <h1 style={{ fontSize: '2rem' }}>Equipment</h1>
      <p className="muted" style={{ maxWidth: '70ch' }}>The same kind of equipment from every department and lab is counted together. Open a block to see how many each department and lab has.</p>
      <div className="row" style={{ margin: 'var(--s-4) 0', flexWrap: 'wrap' }}>
        <label className="searchbar"><Search size={16} /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search equipment, e.g. computer, projector, microscope" aria-label="Search equipment" /></label>
        {data && data.types.length > 1 && <select className="select" style={{ maxWidth: 280 }} value={type} onChange={(e) => setType(e.target.value)} aria-label="Category of equipment"><option value="">All categories</option>{data.types.map((t) => <option key={t}>{t}</option>)}</select>}
        {data && <span className="muted"><Count to="/explore/proof" params={{ m: 'blocks', college: code.toUpperCase(), q: debounced, cat: type }} n={data.totals.equipment}>{data.totals.equipment} block{data.totals.equipment === 1 ? '' : 's'}</Count> · <Count to="/explore/proof" params={{ m: 'units', college: code.toUpperCase(), q: debounced, cat: type }} n={data.totals.units}>{units(data.totals.units)}</Count></span>}
      </div>
      {error ? <Err error={error} /> : !data ? <div className="grid cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} h={180} />)}</div> : !data.items.length ? <EmptyState title="Nothing to show" icon={FlaskConical}>No published equipment matches. Try a different word.</EmptyState> : (
        <div className="grid cols-3">{data.items.map((e) => (
          <Card hover key={e.slug}>
            {e.photoId ? <img className="thumb" src={`/api/public/files/${e.photoId}`} alt={e.name} loading="lazy" /> : <div className="thumb thumb-empty"><FlaskConical size={32} /></div>}
            <Badge>{e.type}</Badge>
            <h3 style={{ margin: 'var(--s-2) 0' }}>{e.name}</h3>
            {e.purpose && <p className="muted clamp">{e.purpose}</p>}
            <div className="counts"><C code={code} slug={e.slug} m="units" n={e.units}><Badge tone="primary">{units(e.units)}</Badge></C>{Object.keys(e.subtypes).length > 1 && Object.entries(e.subtypes).map(([k, v]) => <C key={k} code={code} slug={e.slug} m="units" kind={k} n={v}><Badge>{k} {v}</Badge></C>)}{e.working !== null && <C code={code} slug={e.slug} m="working" n={e.working}><Badge tone={e.working === e.units ? 'success' : 'warning'}>{e.working} working</Badge></C>}<C code={code} slug={e.slug} m="labs" n={e.labs}><Badge>{e.labs} lab{e.labs === 1 ? '' : 's'}</Badge></C></div>
            <p className="muted" style={{ fontSize: 13 }}>{e.departments.slice(0, 4).map((d, i) => <Fragment key={d.department}>{i > 0 && ' · '}<C code={code} slug={e.slug} m="units" dept={d.department} n={d.units}>{d.department} {d.units}</C></Fragment>)}{e.departments.length > 4 ? ' · …' : ''}</p>
            <p style={{ marginTop: 'var(--s-3)' }}><Link to={`/explore/c/${code}/equipment/${e.slug}`} className="row">Details <ArrowRight size={14} /></Link></p>
          </Card>))}</div>)}
    </Page>
  )
}

const dash = (v) => v || '–'

/** One lab inside a department: its total, and on opening, every entry exactly as the lab entered it. */
function LabBlock({ lab, subtypeNames }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="blk-lab">
      <button type="button" className="blk-row" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronRight size={16} className={`blk-chev ${open ? 'on' : ''}`} /><b>{lab.lab}</b>
        <span className="blk-nums"><Badge tone="primary">{units(lab.units)}</Badge>{subtypeNames.length > 0 && Object.entries(lab.subtypes).map(([k, v]) => <Badge key={k}>{k} {v}</Badge>)}{lab.notWorking > 0 && <Badge tone="warning">{lab.notWorking} not working</Badge>}</span>
      </button>
      {open && (
        <div className="blk-inner">
          <div className="blk-scroll"><table className="kv blk-table"><thead><tr><th>Name as entered</th><th>Make / model</th><th>Configuration</th><th>Year</th><th>Units</th><th>Working</th></tr></thead>
            <tbody>{lab.entries.map((e) => (
              <tr key={e.equipmentId}><td><Link to={`/explore/equipment/${e.equipmentId}`}>{e.name}</Link></td><td>{dash(e.brand)}</td><td>{dash([e.variant, e.configuration].filter(Boolean).join(' · '))}</td><td>{dash(e.year)}</td><td>{e.units}</td><td>{e.working === null ? 'not recorded' : e.working}</td></tr>))}</tbody></table></div>
          <p style={{ margin: 'var(--s-2) 0 0' }}><Link to={`/explore/lab/${lab.labId}`} className="row">Open this lab <ArrowRight size={14} /></Link></p>
        </div>)}
    </div>
  )
}

/** Public: one block (for example Computers) across the whole college: totals > departments > labs > entries. */
export function CollegeEquipmentDetail() {
  const { code, slug } = useParams()
  const [params, setParams] = useSearchParams()
  const openDept = params.get('dept') || ''
  const { data, error } = useLoad(`/public/colleges/${code}/equipment/${slug}`)
  const g = data?.equipment
  const toggle = (d) => setParams(openDept === d ? {} : { dept: d }, { replace: true })
  const kinds = g ? g.subtypeNames.filter((k) => g.subtypes[k]) : []
  return (
    <Page>
      <Back to={`/explore/c/${code}/equipment`}>All equipment</Back>
      {error ? <Err error={error} /> : !data ? <Skeleton h={300} /> : (
        <div style={{ maxWidth: 940 }}>
          <div className="row"><Badge tone="primary">{data.college.name}</Badge><Badge>{g.category}</Badge></div>
          <h1 style={{ fontSize: '2rem', margin: 'var(--s-3) 0' }}>{g.name}</h1>
          <div className="eqhead">
            {g.photoId && <img className="thumb" style={{ maxWidth: 320 }} src={`/api/public/files/${g.photoId}`} alt={g.name} />}
            <div>
              <div className="counts"><C code={code} slug={g.slug} m="units" n={g.units}><Badge tone="primary">{units(g.units)}</Badge></C>{kinds.map((k) => <C key={k} code={code} slug={g.slug} m="units" kind={k} n={g.subtypes[k]}><Badge>{k} {g.subtypes[k]}</Badge></C>)}{g.working !== null && <C code={code} slug={g.slug} m="working" n={g.working}><Badge tone="success">{g.working} working</Badge></C>}{g.notWorking > 0 && <C code={code} slug={g.slug} m="notworking" n={g.notWorking}><Badge tone="warning">{g.notWorking} not working</Badge></C>}<C code={code} slug={g.slug} m="departments" n={g.departments.length}><Badge>{g.departments.length} department{g.departments.length === 1 ? '' : 's'}</Badge></C><C code={code} slug={g.slug} m="labs" n={g.labCount}><Badge>{g.labCount} lab{g.labCount === 1 ? '' : 's'}</Badge></C></div>
              <p style={{ fontSize: '1.05rem', maxWidth: '65ch' }}>{data.summary.text}</p>
            </div>
          </div>
          <section className="eq-sec"><h3>By department</h3>
            <p className="muted">Choose a department to see its labs, then a lab to see each entry.</p>
            {g.departments.map((d) => (
              <div key={d.department} className="blk-dept">
                <button type="button" className="blk-row blk-head" aria-expanded={openDept === d.department} onClick={() => toggle(d.department)}>
                  <ChevronRight size={18} className={`blk-chev ${openDept === d.department ? 'on' : ''}`} /><b>{d.department}</b>
                  <span className="blk-nums"><span className="muted">{d.labs.length} lab{d.labs.length === 1 ? '' : 's'}</span><Badge tone="primary">{units(d.units)}</Badge>{kinds.length > 0 && kinds.map((k) => <Badge key={k}>{k} {d.subtypes[k] || 0}</Badge>)}{d.notWorking > 0 && <Badge tone="warning">{d.notWorking} not working</Badge>}</span>
                </button>
                {openDept === d.department && <div className="blk-inner">{d.labs.map((l) => <LabBlock key={l.labId} lab={l} subtypeNames={kinds} />)}</div>}
              </div>))}
          </section>
          {!g.isFamily && g.specs.length > 0 && <section className="eq-sec"><h3>Main specifications</h3><ul className="vlist">{g.specs.map((x) => <li key={x}>{x}</li>)}</ul></section>}
          {g.courses.length > 0 && <section className="eq-sec"><h3>Used for</h3><ul className="vlist">{g.courses.map((x) => <li key={x}>{x}</li>)}</ul></section>}
        </div>)}
    </Page>
  )
}

/** Public lab record: lab information + every published equipment with its public details and photo. Print or save as PDF. */
export function PublicLabRecord() {
  const { id } = useParams()
  const { data, error } = useLoad(`/public/labs/${id}/record`)
  return (
    <Page className="record">
      <div className="row no-print"><Back to={`/explore/lab/${id}`}>Lab page</Back><span className="spacer" /><button className="btn btn-primary" onClick={() => window.print()}><Download size={16} /> Download PDF / Print</button></div>
      {error ? <Err error={error} /> : !data ? <Skeleton h={300} /> : (
        <>
          <p className="muted no-print">Tip: in the print window choose <b>Save as PDF</b> as the destination.</p>
          <h1 style={{ fontSize: '1.8rem' }}>{data.lab.name}</h1>
          <p className="muted">{data.lab.department} · {data.lab.collegeName}<br />{data.lab.collegeAddress}</p>
          <p>{data.lab.description}</p>
          <p className="muted">{[data.lab.building, data.lab.floor && `Floor ${data.lab.floor}`, data.lab.room && `Room ${data.lab.room}`, data.lab.accessibility].filter(Boolean).join(' · ')}</p>
          <p><b>Lab coordinator:</b> {[data.lab.coordinatorName, data.lab.coordinatorEmail, data.lab.coordinatorPhone].filter(Boolean).join(' · ')}</p>
          {data.equipment.map((e) => (
            <div key={e.id} className="rec-eq">
              <h2 style={{ fontSize: '1.2rem' }}>{e.name} <small className="muted">{e.type}</small></h2>
              <div className="rec-body">
                {e.photoId && <img className="thumb" src={`/api/public/files/${e.photoId}`} alt={e.name} />}
                <div><EquipmentSections sections={e.sections} data={e.data} /></div>
              </div>
            </div>))}
        </>)}
    </Page>
  )
}
