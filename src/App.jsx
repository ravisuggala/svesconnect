import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { PortalLayout, PublicLayout } from './layouts/Layouts'
import { CollegeGuard, RequireAuth } from './core/auth'
import { MODULES } from './core/modules'
import Home from './pages/Home'
import Login from './pages/Login'
import Portal from './pages/Portal'
import Chatbot from './pages/Chatbot'
import ModulePlaceholder from './modules/ModulePlaceholder'
import SearchPage from './modules/search/SearchPage'
import ChangePassword from './pages/ChangePassword'
import Accounts from './modules/org/Accounts'
import LabHome from './modules/labs/LabHome'
import EquipmentFlow from './modules/labs/EquipmentFlow'
import EquipmentView from './modules/labs/EquipmentView'
import LabsOverview from './modules/labs/LabsOverview'
import LabDetail from './modules/labs/LabDetail'
import LabRecord from './modules/labs/LabRecord'
import LabReview from './modules/labs/LabReview'
import Dashboard from './modules/dashboards/Dashboard'
import { EquipmentReport, LabsReport } from './modules/labs/Reports'
import { CollegeEquipment, CollegeEquipmentDetail, PublicLabRecord } from './modules/labs/PublicEquipment'
import { ExploreCollege, ExploreColleges, ExploreDepartment, ExploreEquipment, ExploreLab } from './modules/labs/Explore'
import { ProofPage } from './ui/CountProof'
import { Colleges as ChairmanColleges, Overview as ChairmanOverview } from './modules/chairman/Overview'
import ChairmanCollege from './modules/chairman/College'
import ChairmanEquipment from './modules/chairman/Equipment'
import ChairmanBlock from './modules/chairman/EquipmentBlock'
import { Events as ChairmanEvents, Labs as ChairmanLabs, People as ChairmanPeople } from './modules/chairman/Lists'
import AdminConsole from './modules/admin/AdminConsole'
import { EventPublic, EventsHome } from './modules/events/EventsPublic'
import EventsManage from './modules/events/EventsManage'
import EventWorkspace from './modules/events/EventWorkspace'

function ScrollToHash() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) setTimeout(() => document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' }), 50)
    else window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

// Modules with a real implementation; everything else shows its planned scope.
const IMPLEMENTED = { admin: <AdminConsole />, search: <SearchPage /> }

export default function App() {
  return (
    <>
      <ScrollToHash />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/explore" element={<ExploreColleges />} />
          <Route path="/explore/proof" element={<ProofPage kind="public" />} />
          <Route path="/explore/c/:code" element={<ExploreCollege />} />
          <Route path="/explore/c/:code/d/:dept" element={<ExploreDepartment />} />
          <Route path="/explore/c/:code/equipment" element={<CollegeEquipment />} />
          <Route path="/explore/c/:code/equipment/:slug" element={<CollegeEquipmentDetail />} />
          <Route path="/explore/lab/:id/record" element={<PublicLabRecord />} />
          <Route path="/explore/lab/:id" element={<ExploreLab />} />
          <Route path="/explore/equipment/:id" element={<ExploreEquipment />} />
          <Route path="/events" element={<EventsHome />} />
          <Route path="/events/:id" element={<EventPublic />} />
        </Route>
        <Route element={<PortalLayout />}>
          <Route path="/portal" element={<RequireAuth><Portal /></RequireAuth>} />
          <Route path="/assistant" element={<Chatbot />} />
          <Route path="/change-password" element={<RequireAuth allowDefaultPassword><ChangePassword /></RequireAuth>} />
          {/* Each college has its own route space: /c/<code>/... Same screens, scoped to that college by the API. */}
          <Route path="/c/:college" element={<CollegeGuard />}>
            <Route path="hods" element={<RequireAuth roles={['principal']}><Accounts kind="hod" /></RequireAuth>} />
            <Route path="labs" element={<RequireAuth roles={['hod']}><Accounts kind="lab_incharge" /></RequireAuth>} />
            <Route path="lab" element={<RequireAuth roles={['lab_incharge']}><LabHome /></RequireAuth>} />
            <Route path="lab/equipment/:id/fill" element={<RequireAuth roles={['lab_incharge']}><EquipmentFlow /></RequireAuth>} />
            <Route path="lab-details" element={<RequireAuth roles={['chairman', 'hod', 'principal', 'admin']}><LabsOverview /></RequireAuth>} />
            <Route path="dashboard" element={<RequireAuth roles={['chairman', 'principal', 'hod', 'admin']}><Dashboard /></RequireAuth>} />
            <Route path="lab-details/:labId/review" element={<RequireAuth roles={['chairman', 'hod', 'principal', 'admin']}><LabReview /></RequireAuth>} />
            <Route path="lab-details/equipment/:id/edit" element={<RequireAuth roles={['hod', 'admin']}><EquipmentFlow /></RequireAuth>} />
            <Route path="report/labs" element={<RequireAuth roles={['chairman', 'hod', 'principal', 'admin']}><LabsReport /></RequireAuth>} />
            <Route path="report/equipment" element={<RequireAuth roles={['chairman', 'hod', 'principal', 'admin']}><EquipmentReport /></RequireAuth>} />
            <Route path="lab/record" element={<RequireAuth roles={['lab_incharge']}><LabRecord /></RequireAuth>} />
            <Route path="lab-details/:labId/record" element={<RequireAuth roles={['chairman', 'hod', 'principal', 'admin']}><LabRecord /></RequireAuth>} />
            <Route path="lab-details/:labId" element={<RequireAuth roles={['chairman', 'hod', 'principal', 'admin', 'lab_incharge']}><LabDetail /></RequireAuth>} />
            <Route path="equipment/:id" element={<EquipmentView />} />
            <Route path="proof" element={<RequireAuth roles={['chairman', 'hod', 'principal', 'admin']}><ProofPage kind="college" /></RequireAuth>} />
            <Route path="events" element={<RequireAuth roles={['chairman', 'hod', 'principal', 'admin']}><EventsManage /></RequireAuth>} />
            <Route path="event/:id" element={<EventWorkspace />} />
            <Route path="principal" element={<RequireAuth roles={['admin']}><Accounts kind="principal" /></RequireAuth>} />
          </Route>
          <Route path="/chairman" element={<RequireAuth roles={['chairman', 'admin']}><ChairmanOverview /></RequireAuth>} />
          <Route path="/chairman/colleges" element={<RequireAuth roles={['chairman', 'admin']}><ChairmanColleges /></RequireAuth>} />
          <Route path="/chairman/college/:code" element={<RequireAuth roles={['chairman', 'admin']}><ChairmanCollege /></RequireAuth>} />
          <Route path="/chairman/equipment" element={<RequireAuth roles={['chairman', 'admin']}><ChairmanEquipment /></RequireAuth>} />
          <Route path="/chairman/equipment/:slug" element={<RequireAuth roles={['chairman', 'admin']}><ChairmanBlock /></RequireAuth>} />
          <Route path="/chairman/labs" element={<RequireAuth roles={['chairman', 'admin']}><ChairmanLabs /></RequireAuth>} />
          <Route path="/chairman/events" element={<RequireAuth roles={['chairman', 'admin']}><ChairmanEvents /></RequireAuth>} />
          <Route path="/chairman/people" element={<RequireAuth roles={['chairman', 'admin']}><ChairmanPeople /></RequireAuth>} />
          <Route path="/chairman/proof" element={<RequireAuth roles={['chairman', 'admin']}><ProofPage kind="chairman" /></RequireAuth>} />
          <Route path="/admin/proof" element={<RequireAuth roles={['admin']}><ProofPage kind="admin" /></RequireAuth>} />
          {MODULES.filter((m) => m.key !== 'events').map((m) => {
            const page = IMPLEMENTED[m.key] ?? <ModulePlaceholder module={m} />
            return <Route key={m.key} path={m.path} element={m.needsLogin ? <RequireAuth roles={m.roles}>{page}</RequireAuth> : page} />
          })}
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
