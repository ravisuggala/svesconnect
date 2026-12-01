import { Link, useSearchParams } from 'react-router-dom'
import { fmt, money } from '../../ui/Charts'
import { BlockCards, Grid, N, Page, Section } from './parts'
import { useData } from './shared'

/** Equipment-wise across the whole society: one block per kind, naming every college that has it, and a college-by-college table. */
export default function Equipment() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || '', college = params.get('college') || '', category = params.get('category') || '', shared = params.get('shared') === '1', table = params.get('view') === 'table'
  const set = (key, value) => { const p = new URLSearchParams(params); if (value) p.set(key, value); else p.delete(key); setParams(p, { replace: true }) }
  const state = useData(`/chairman/equipment${college ? `?college=${college}` : ''}`)
  const d = state.data
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const blocks = (d?.blocks || []).filter((b) => (!category || b.category === category) && (!shared || b.shared)
    && words.every((w) => `${b.name} ${b.category} ${b.names.join(' ')} ${b.colleges.map((c) => `${c.name} ${c.code}`).join(' ')}`.toLowerCase().includes(w)))
  const categories = [...new Set((d?.blocks || []).map((b) => b.category))].sort()
  const columnsFor = d ? d.colleges.filter((c) => !college || c.code === college) : []
  return (
    <Page title="Equipment across colleges" sub="The same kind of equipment is one block, with every college that has it" state={state}>
      {d && <>
        <div className="chm-filters no-print">
          <input className="input" placeholder="Search equipment or college" value={q} onChange={(e) => set('q', e.target.value)} aria-label="Search equipment" />
          <select className="select" value={college} onChange={(e) => set('college', e.target.value)} aria-label="College"><option value="">All colleges</option>{d.colleges.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
          <select className="select" value={category} onChange={(e) => set('category', e.target.value)} aria-label="Category"><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>
          <label><input type="checkbox" checked={shared} onChange={(e) => set('shared', e.target.checked ? '1' : '')} /> Only equipment in 2+ colleges</label>
          <span className="spacer" />
          <button type="button" className={`btn btn-sm ${table ? 'btn-ghost' : 'btn-primary'}`} onClick={() => set('view', '')}>Blocks</button>
          <button type="button" className={`btn btn-sm ${table ? 'btn-primary' : 'btn-ghost'}`} onClick={() => set('view', 'table')}>College-by-college table</button>
        </div>
        <p className="muted" style={{ margin: 0 }}>Showing {fmt(blocks.length)} of {fmt(d.blocks.length)} kinds of equipment.</p>
        {!table ? <BlockCards blocks={blocks} college={college} /> : (
          <Section title="Units of each equipment in each college" note="– means the college has no record of it.">
            <Grid rowKey="slug" rows={blocks} empty="No equipment matches." columns={[
              { key: 'name', label: 'Equipment', render: (b) => <><Link to={`/chairman/equipment/${b.slug}`}><b>{b.name}</b></Link><small>{b.category}</small></> },
              ...columnsFor.map((c) => ({ key: c.code, label: c.code, num: true, render: (b) => { const mine = b.colleges.find((x) => x.code === c.code); return mine ? <N n={mine.units} m="units" filters={{ block: b.slug, college: c.code }} /> : '–' } })),
              { key: 'units', label: 'All units', num: true, render: (b) => <N n={b.units} m="units" filters={{ block: b.slug, college }} /> },
              { key: 'investment', label: 'Investment', num: true, render: (b) => (b.investment ? <N n={b.investment} m="investment" filters={{ block: b.slug, college }} money /> : money(0)) },
            ]} />
          </Section>)}
      </>}
    </Page>
  )
}
