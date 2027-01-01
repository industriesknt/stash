import { useEffect, useState } from 'react'
import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { loadSettings, supabase } from './lib/api'
import Home from './screens/Home'
import Goals from './screens/Goals'
import GoalEditor from './screens/GoalEditor'
import GoalReveal from './screens/GoalReveal'
import Estimate from './screens/Estimate'
import Activity from './screens/Activity'
import Settings from './screens/Settings'
import SignIn from './screens/SignIn'
import Onboarding from './screens/Onboarding'
import { CalendarIcon, HomeIcon, SettingsIcon, TargetIcon } from './components/icons'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [needsOnboarding, setNeedsOnboarding] = useState(false)
  // A password-recovery link arrives with a temporary session: the app must ask
  // for a new password before showing anything else.
  const [recovering, setRecovering] = useState(false)

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
      if (data.session) {
        void loadSettings().then((s) => setNeedsOnboarding(!s?.onboarded)).catch(() => setNeedsOnboarding(false))
      }
    })
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!ready) return <div className="screen" />
  if (recovering) return <SignIn initialMode="newpassword" onDone={() => setRecovering(false)} />
  if (!session) return <SignIn />
  if (needsOnboarding) return <Onboarding onDone={() => setNeedsOnboarding(false)} />

  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/goals" element={<Goals />} />
        <Route path="/goals/estimate" element={<Estimate />} />
        <Route path="/goals/new" element={<GoalEditor />} />
        <Route path="/goals/:id" element={<GoalEditor />} />
        <Route path="/goals/:id/reveal" element={<GoalReveal />} />
        <Route path="/activity" element={<Activity />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <nav className="tabbar">
        <NavLink to="/" end className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
          <HomeIcon /><span>Home</span>
        </NavLink>
        <NavLink to="/goals" className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
          <TargetIcon /><span>Goals</span>
        </NavLink>
        <NavLink to="/activity" className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
          <CalendarIcon /><span>Activity</span>
        </NavLink>
        <NavLink to="/settings" className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
          <SettingsIcon /><span>Settings</span>
        </NavLink>
      </nav>
    </HashRouter>
  )
}
