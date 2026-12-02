import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router'

import Layout from './components/Layout.jsx'
import Booking from './pages/booking/Booking.jsx'
import Contact from './pages/contact/Contact.jsx'
import Gallery from './pages/gallery/Gallery.jsx'
import Home from './pages/home/Home.jsx'
import CookiePolicy from './pages/legal/CookiePolicy.jsx'
import PrivacyPolicy from './pages/legal/PrivacyPolicy.jsx'
import Terms from './pages/legal/Terms.jsx'
import NotFound from './pages/not-found/NotFound.jsx'
import Services from './pages/services/Services.jsx'

// The staff panel is its own chunk: public visitors never download it.
const StaffApp = lazy(() => import('./pages/staff/StaffApp.jsx'))

export default function App() {
  return (
    <Routes>
      <Route
        path="staff/*"
        element={
          <Suspense
            fallback={
              <p role="status" className="p-8 text-center">
                …
              </p>
            }
          >
            <StaffApp />
          </Suspense>
        }
      />
      {/* Addresses of the old site. */}
      <Route path="barber-login" element={<Navigate to="/staff" replace />} />
      <Route path="barber-dashboard" element={<Navigate to="/staff" replace />} />
      <Route path="all-appointments" element={<Navigate to="/staff" replace />} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="services" element={<Services />} />
        <Route path="booking" element={<Booking />} />
        <Route path="gallery" element={<Gallery />} />
        <Route path="contact" element={<Contact />} />
        <Route path="privacy" element={<PrivacyPolicy />} />
        <Route path="cookies" element={<CookiePolicy />} />
        <Route path="terms" element={<Terms />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
