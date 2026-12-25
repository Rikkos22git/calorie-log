import { Suspense, lazy, useEffect, useState } from 'react'
import { Icon } from './components/ui'
import { useStore } from './lib/store'
import { TodayScreen } from './screens/TodayScreen'
import { FoodsScreen } from './screens/FoodsScreen'
import { SettingsScreen } from './screens/SettingsScreen'

// Recharts is large: load it only when Progress opens (the service worker still precaches it).
const ProgressScreen = lazy(() => import('./screens/ProgressScreen').then((m) => ({ default: m.ProgressScreen })))

const TABS = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'foods', label: 'Foods', icon: 'foods' },
  { id: 'progress', label: 'Progress', icon: 'progress' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
] as const
type Tab = (typeof TABS)[number]['id']

function readHash(): string[] {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  return parts.length ? parts : ['today']
}

export default function App() {
  const [route, setRoute] = useState(readHash)
  const { saved, loadProblem, sync } = useStore()

  useEffect(() => {
    const onHash = () => {
      setRoute(readHash())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const tab: Tab = TABS.some((t) => t.id === route[0]) ? (route[0] as Tab) : 'today'
  let screen
  if (tab === 'foods') screen = <FoodsScreen />
  else if (tab === 'progress') screen = <ProgressScreen />
  else if (tab === 'settings') screen = <SettingsScreen />
  else screen = <TodayScreen day={route[1]} />

  return (
    <div className="app">
      <nav className="nav" aria-label="Sections">
        <p className="nav-brand">Calorie Log</p>
        <ul>
          {TABS.map((t) => (
            <li key={t.id}>
              <a href={`#/${t.id}`} className="nav-item" aria-current={t.id === tab ? 'page' : undefined}>
                <Icon name={t.icon} />
                <span>{t.label}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main className="main">
        {loadProblem && (
          <p className="banner banner-error" role="alert">
            {loadProblem}
          </p>
        )}
        {!saved && !loadProblem && (
          <p className="banner banner-error" role="alert">
            Your browser didn't allow saving. Recent changes may be lost if you close this page. Export a backup from Settings.
          </p>
        )}
        {sync.state === 'signed-out' && tab !== 'settings' && (
          <p className="banner" role="status">
            Your sign-in has expired, so changes aren't syncing. They're safe on this device. <a href="#/settings">Sign in again</a>
          </p>
        )}
        <Suspense fallback={<div className="screen" />}>{screen}</Suspense>
      </main>
    </div>
  )
}
