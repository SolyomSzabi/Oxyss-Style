import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'

import App from './App.jsx'
import { ConsentProvider } from './lib/consent.jsx'
import { IS_DEMO } from './lib/demoMode.ts'
import { languageOfPath, languagePrefix } from './lib/language.ts'
import { setPrefetched } from './lib/prefetched.ts'
import './i18n.js'
import './index.css'

const { pathname, search } = window.location
const root = document.getElementById('root')
const embedded = document.getElementById('prefetched')
if (embedded) setPrefetched(JSON.parse(embedded.textContent))

const appAt = (basename, DemoBar) => (
  <StrictMode>
    <BrowserRouter basename={basename}>
      {DemoBar && <DemoBar />}
      <ConsentProvider>
        <App />
      </ConsentProvider>
    </BrowserRouter>
  </StrictMode>
)

// The public pages arrive as finished HTML, which React takes over as it is. The exception
// is a booking link with choices in it: its HTML shows the first step, not the chosen one.
const matchesHtml = root.hasChildNodes() && !(search && pathname.endsWith('/booking'))

async function openDemo() {
  // Loaded before anything renders, so not even the first request leaves for the real server.
  const [{ startDemo }, { default: DemoBar }] = await Promise.all([
    import('./demo/start.ts'),
    import('./demo/DemoBar.tsx'),
  ])
  startDemo()
  document.documentElement.dataset.demo = ''
  createRoot(root).render(appAt('/demo', DemoBar))
}

const app = appAt(languagePrefix(languageOfPath(pathname)) || '/')
if (IS_DEMO) openDemo()
else if (matchesHtml) hydrateRoot(root, app)
else createRoot(root).render(app)
