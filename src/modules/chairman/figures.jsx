// The figures every Chairman page shows the same way.
import { N } from './parts'

export const mainTiles = (t, extra = []) => [
  ...extra,
  { label: 'Departments', n: t.departments, m: 'departments' }, { label: 'Labs', n: t.labs, m: 'labs' }, { label: 'Equipment entries', n: t.entries, m: 'entries', note: 'records typed by the labs' }, { label: 'Units', n: t.units, m: 'units', note: 'physical items' },
  { label: 'Working units', n: t.working, m: 'working', tone: 'good' }, { label: 'Not working units', n: t.notWorking, m: 'notworking', tone: t.notWorking ? 'bad' : '' }, { label: 'Investment', n: t.investment, m: 'investment', money: true },
  { label: 'High-value entries', n: t.highValue, m: 'highvalue', note: 'one unit above ₹1,50,000' },
]

/** The usual figure columns of a table row; `filtersOf(row)` gives the filter that row was counted with. */
export const figureColumns = (filtersOf) => [
  ['entries', 'Entries', 'entries'], ['units', 'Units', 'units'], ['working', 'Working', 'working'], ['notWorking', 'Not working', 'notworking'], ['notApproved', 'Not yet approved', 'entries', { state: 'notapproved' }], ['investment', 'Investment', 'investment', null, true],
].map(([key, label, m, extra, isMoney]) => ({ key, label, num: true, render: (r) => <N n={r[key]} m={m} filters={{ ...filtersOf(r), ...extra }} money={isMoney} /> }))
