import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'

import App from './App.jsx'
import { ConsentProvider } from './lib/consent.jsx'
import { languageOfPath, languagePrefix } from './lib/language.js'
import { setPrefetched } from './lib/prefetched.js'
import './i18n.js'
import './index.css'

const { pathname, search } = window.location
const root = document.getElementById('root')
const embedded = document.getElementById('prefetched')
if (embedded) setPrefetched(JSON.parse(embedded.textContent))

const app = (
  <StrictMode>
    <BrowserRouter basename={languagePrefix(languageOfPath(pathname)) || '/'}>
      <ConsentProvider>
        <App />
      </ConsentProvider>
    </BrowserRouter>
  </StrictMode>
)

// The public pages arrive as finished HTML, which React takes over as it is. The exception
// is a booking link with choices in it: its HTML shows the first step, not the chosen one.
const matchesHtml = root.hasChildNodes() && !(search && pathname.endsWith('/booking'))
if (matchesHtml) hydrateRoot(root, app)
else createRoot(root).render(app)
