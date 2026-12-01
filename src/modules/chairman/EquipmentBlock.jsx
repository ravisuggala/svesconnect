import { useEffect } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { fmt, money } from '../../ui/Charts'
import { Attention, Grid, N, Page, Section, Tiles } from './parts'
import { figureColumns } from './figures'
import { lc, useData } from './shared'

/** The lowest and highest price of one unit among a college's entries (prices of one unit are never averaged). */
const priceRange = (college) => {
  const each = college.departments.flatMap((d) => d.labs).flatMap((l) => l.rows).map((r) => r.each).filter((v) => v)
  if (!each.length) return 'No cost entered'
  const low = Math.min(...each), high = Math.max(...each)
  return low === high ? money(low) : `${money(low)} to ${money(high)}`
}

export default function EquipmentBlock() {
  const { slug } = useParams()
  const { hash } = useLocation()
  const state = useData(`/chairman/equipment/${encodeURIComponent(slug)}`)
  const d = state.data
  const b = d?.block
  useEffect(() => { if (d && hash) document.getElementById(`college-${hash.slice(1)}`)?.scrollIntoView({ block: 'start' }) }, [d, hash])
  return (
    <Page title={b?.name || 'Equipment'} sub={b ? `${b.category}${b.about ? ` · ${b.about}` : ''}` : ''} state={state} actions={<Link className="btn btn-ghost" to="/chairman/equipment">All equipment</Link>}>
      {d && <>
        <div className="chm-chips" aria-label="Colleges that have it">{b.colleges.map((c) => <a key={c.code} href={`#college-${c.code}`} onClick={(e) => { e.preventDefault(); document.getElementById(`college-${c.code}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>{c.name}: {fmt(c.units)} units</a>)}</div>
        <Tiles filters={{ block: b.slug }} items={[
          { label: 'Colleges', n: b.colleges.length, m: 'colleges' }, { label: 'Labs', n: b.labs, m: 'labs' }, { label: 'Entries', n: b.entries, m: 'entries' }, { label: 'Units', n: b.units, m: 'units' },
          { label: 'Working units', n: b.working, m: 'working', tone: 'good' }, { label: 'Not working units', n: b.notWorking, m: 'notworking', tone: b.notWorking ? 'bad' : '' }, { label: 'Investment', n: b.investment, m: 'investment', money: true },
          ...Object.entries(b.kinds).map(([k, v]) => ({ label: k, n: v, m: 'units', params: { kind: k } })),
        ]} />
        <Attention t={{ ...b, emptyLabs: 0 }} filters={{ block: b.slug }} />
        <Section title="College-wise comparison">
          <Grid rowKey="code" rows={d.tree} columns={[
            { key: 'name', label: 'College', render: (c) => <Link to={`/chairman/college/${c.code}`}><b>{c.name}</b></Link> },
            { key: 'labs', label: 'Labs', num: true, render: (c) => <N n={c.departments.reduce((s, x) => s + x.labs.length, 0)} m="labs" filters={{ block: b.slug, college: c.code }} /> },
            ...figureColumns((c) => ({ block: b.slug, college: c.code })),
            { key: 'price', label: 'Price of one unit', num: true, render: priceRange },
          ]} />
          {d.notIn.length > 0 && <p className="muted chm-note" style={{ marginTop: 10 }}>No record of this equipment in: {d.notIn.map((c) => `${c.name}${c.hasRecords ? '' : ' (no equipment entered yet)'}`).join(', ')}.</p>}
        </Section>
        {d.tree.map((c) => (
          <div key={c.code} id={`college-${c.code}`} className="chm-target">
            <Section title={`${c.name}: ${fmt(c.units)} units`}>
              {c.departments.map((dep) => (
                <div key={dep.department} className="chm-dept">
                  <h3>{dep.department} department · <N n={dep.units} m="units" filters={{ block: b.slug, college: c.code, dept: dep.department }} /> units</h3>
                  {dep.labs.map((l) => (
                    <div key={l.labId} className="chm-lab">
                      <h4><Link to={`/c/${lc(c.code)}/lab-details/${l.labId}/review`}>{l.lab}</Link> · <N n={l.units} m="units" filters={{ block: b.slug, college: c.code, lab: l.labId }} /> units</h4>
                      <Grid rowKey="id" rows={l.rows} columns={[
                        { key: 'name', label: 'Name as entered', render: (r) => <><Link to={`/c/${lc(c.code)}/equipment/${r.id}`}>{r.name}</Link>{r.variant && <small>{r.variant}</small>}</> },
                        { key: 'brand', label: 'Make / model' }, { key: 'year', label: 'Year bought' }, { key: 'units', label: 'Units', num: true }, { key: 'working', label: 'Working', num: true, render: (r) => r.working },
                        { key: 'problem', label: 'Not working', num: true, render: (r) => r.repair + r.notInUse },
                        { key: 'cost', label: 'Total cost', num: true, render: (r) => (r.cost ? money(r.cost) : '–') }, { key: 'each', label: 'Price of one unit', num: true, render: (r) => (r.each ? money(r.each) : '–') },
                        { key: 'vendor', label: 'Vendor' }, { key: 'status', label: 'Status' },
                      ]} />
                    </div>))}
                </div>))}
            </Section>
          </div>))}
      </>}
    </Page>
  )
}
