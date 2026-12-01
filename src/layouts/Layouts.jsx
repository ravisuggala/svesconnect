import { useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { BarChart3, Bot, Building2, CalendarDays, FlaskConical, Globe, Home, KeyRound, LayoutDashboard, LayoutGrid, LogIn, LogOut, Search, ShieldCheck, Users, Wrench } from 'lucide-react'
import { Button, Navbar, Sidebar } from '../ui'
import { useAuth } from '../core/auth'
import { MODULES } from '../core/modules'
import { ROLE_LABEL, homePath } from '../core/roles'

// `workspace`: on public pages a signed-in person gets one button back to their own area.
function UserArea({ workspace }) {
  const { user, logout } = useAuth()
  return user ? (
    <span className="row" style={{ gap: 8, marginLeft: 8 }}>
      <span className="muted" style={{ fontSize: 13 }}>{user.name} · {ROLE_LABEL[user.role] || user.role}{user.role !== 'admin' && user.role !== 'chairman' && user.college ? ` · ${user.college.code}` : ''}</span>
      {workspace && <Button as={Link} to={homePath(user)} size="sm"><LayoutDashboard size={14} /> My workspace</Button>}
      <Button variant="ghost" size="sm" onClick={logout}><LogOut size={14} /> Sign out</Button>
    </span>
  ) : (
    <Button as={Link} to="/login" size="sm" style={{ marginLeft: 8 }}><LogIn size={14} /> Sign in</Button>
  )
}

const publicLinks = [{ to: '/', label: 'Home' }, { to: '/explore', label: 'Explore Labs' }, { to: '/events', label: 'Events' }, { to: '/#modules', label: 'Modules', plain: true }, { to: '/search', label: 'Search' }, { to: '/assistant', label: 'AI Assistant' }]

function Footer() {
  return (
    <footer style={{ background: 'var(--c-ink)', color: 'var(--c-on-ink)', padding: 'var(--s-6) 0', marginTop: 'var(--s-7)' }}>
      <div className="container row" style={{ justifyContent: 'space-between' }}>
        <span className="row"><img className="logo-chip" src="/logo.jpg" alt="Vishnu Universal Learning logo" height="52" /><span><b>SVES Connect</b><br /><small>Sri Vishnu Educational Society · svesconnect.in</small></span></span>
        <small>© {new Date().getFullYear()} Sri Vishnu Educational Society. All rights reserved.</small>
      </div>
    </footer>
  )
}

export function PublicLayout() {
  return (<><Navbar links={publicLinks} right={<UserArea workspace />} /><Outlet /><Footer /></>)
}

export function PortalLayout() {
  const [open, setOpen] = useState(false)
  const { user } = useAuth()
  const c = user?.college?.code?.toLowerCase()
  const mine = !user ? [] : {
    college_admin: [{ to: `/c/${c}/dashboard`, label: 'Dashboard', icon: LayoutDashboard }, { to: '/admin', label: 'Administration', icon: ShieldCheck }, { to: `/c/${c}/lab-details`, label: 'Labs & equipment', icon: FlaskConical }, { to: `/c/${c}/events`, label: 'Events & projects', icon: CalendarDays }, { to: `/c/${c}/principal`, label: 'Principal login', icon: Users }, { to: `/explore/c/${c}`, label: 'Public college page', icon: Globe }],
    principal: [{ to: `/c/${c}/dashboard`, label: 'Dashboard', icon: LayoutDashboard }, { to: `/c/${c}/lab-details`, label: 'Labs & equipment', icon: FlaskConical }, { to: `/c/${c}/events`, label: 'Events & projects', icon: CalendarDays }, { to: `/c/${c}/hods`, label: 'Heads of Department', icon: Users }],
    hod: [{ to: `/c/${c}/dashboard`, label: 'Dashboard', icon: LayoutDashboard }, { to: `/c/${c}/lab-details`, label: 'Labs & equipment', icon: FlaskConical }, { to: `/c/${c}/events`, label: 'Events & projects', icon: CalendarDays }, { to: `/c/${c}/labs`, label: 'Lab Coordinators', icon: Users }],
    lab_incharge: [{ to: `/c/${c}/lab`, label: 'My lab', icon: FlaskConical }],
    event_coordinator: [{ to: `/c/${c}/event/${user.eventId}`, label: 'My event', icon: CalendarDays }],
    event_member: [{ to: `/c/${c}/event/${user.eventId}`, label: 'My event', icon: CalendarDays }],
  }[user.role] || []
  // The Chairman has their own menu, plus the pages of whichever college is open.
  const { pathname } = useLocation()
  const open_ = /^\/c\/([^/]+)/.exec(pathname)?.[1] || /^\/chairman\/college\/([^/]+)/.exec(pathname)?.[1]
  const chairman = user?.role === 'chairman' ? [
    { title: 'Chairman', items: [{ to: '/chairman', label: 'Overview', icon: BarChart3, end: true }, { to: '/chairman/colleges', label: 'Colleges', icon: Building2 }, { to: '/chairman/equipment', label: 'Equipment', icon: Wrench }, { to: '/chairman/labs', label: 'Labs', icon: FlaskConical }, { to: '/chairman/events', label: 'Events', icon: CalendarDays }, { to: '/chairman/people', label: 'People', icon: Users }, { to: '/search', label: 'Search', icon: Search }, { to: '/assistant', label: 'AI Assistant', icon: Bot }, { to: '/change-password', label: 'Change password', icon: KeyRound }] },
    ...(open_ ? [{ title: open_.toUpperCase(), items: [{ to: `/chairman/college/${open_.toUpperCase()}`, label: 'College summary', icon: Building2 }, { to: `/c/${open_.toLowerCase()}/dashboard`, label: 'Dashboard', icon: LayoutDashboard }, { to: `/c/${open_.toLowerCase()}/lab-details`, label: 'Labs & equipment', icon: FlaskConical }, { to: `/c/${open_.toLowerCase()}/events`, label: 'Events & projects', icon: CalendarDays }, { to: `/explore/c/${open_.toLowerCase()}`, label: 'Public college page', icon: Globe }] }] : []),
    { title: 'Portal', items: [{ to: '/', label: 'Public home', icon: Home }] },
  ] : null
  const groups = chairman || [
    ...(mine.length ? [{ title: user.college.code, items: [...mine, { to: '/change-password', label: 'Change password', icon: KeyRound }] }] : []),
    { title: 'Portal', items: [{ to: '/portal', label: 'Overview', icon: LayoutGrid }, { to: '/', label: 'Public home', icon: Home }] },
    { title: 'Modules', items: [...MODULES.filter((m) => !m.roles || m.roles.includes(user?.role)).map((m) => ({ to: m.path, label: m.label, icon: m.icon })), { to: '/assistant', label: 'AI Assistant', icon: Bot }] },
  ]
  return (
    <>
      <Navbar links={[]} right={<UserArea />} onMenu={() => setOpen(!open)} />
      <div className="layout">
        <Sidebar groups={groups} open={open} onNavigate={() => setOpen(false)} />
        <main className="main"><Outlet /></main>
      </div>
    </>
  )
}
