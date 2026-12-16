import { Navigate, Route, Routes } from 'react-router'

import RequireAdmin from '../../components/staff/RequireAdmin.jsx'
import RequireStaff from '../../components/staff/RequireStaff.jsx'
import StaffLayout from '../../components/staff/StaffLayout.jsx'
import i18n from '../../i18n.js'
import { AuthProvider } from '../../lib/staffAuth.tsx'
import en from '../../locales/en/staff.json'
import hu from '../../locales/hu/staff.json'
import ro from '../../locales/ro/staff.json'
import Barbers from './admin/Barbers.jsx'
import Blocked from './admin/Blocked.tsx'
import Services from './admin/Services.jsx'
import Appointments from './appointments/Appointments.jsx'
import ManualBooking from './appointments/new/ManualBooking.jsx'
import Offers from './offers/Offers.jsx'
import Schedule from './schedule/Schedule.jsx'
import StaffLogin from './login/StaffLogin.jsx'
import StaffNotFound from './StaffNotFound.jsx'

// The panel's texts are their own namespace and load only with this lazy chunk.
for (const [lng, bundle] of Object.entries({ ro, hu, en })) {
  i18n.addResourceBundle(lng, 'staff', bundle, true, true)
}

/** Everything under /staff. Loaded lazily, so public visitors never download it. */
export default function StaffApp() {
  return (
    // .staff-panel switches the page to the light colours (index.css).
    <div className="staff-panel contents">
      <AuthProvider>
        {/* React 19 moves this into <head>: the panel must not show up in search results. */}
        <meta name="robots" content="noindex, nofollow" />
        <Routes>
          <Route path="login" element={<StaffLogin />} />
          <Route
            element={
              <RequireStaff>
                <StaffLayout />
              </RequireStaff>
            }
          >
            <Route index element={<Navigate to="appointments" replace />} />
            <Route path="appointments" element={<Appointments />} />
            <Route path="appointments/new" element={<ManualBooking />} />
            <Route path="offers" element={<Offers />} />
            <Route path="admin" element={<Navigate to="barbers" replace />} />
            <Route
              path="admin/barbers"
              element={
                <RequireAdmin>
                  <Barbers />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/services"
              element={
                <RequireAdmin>
                  <Services />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/blocked"
              element={
                <RequireAdmin>
                  <Blocked />
                </RequireAdmin>
              }
            />
            <Route path="schedule" element={<Schedule />} />
            <Route path="*" element={<StaffNotFound />} />
          </Route>
        </Routes>
      </AuthProvider>
    </div>
  )
}
