import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Scripts from './pages/Scripts'
import TopicPage from './pages/TopicPage'
import Topics from './pages/Topics'

function Layout() {
  const { user, logout } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          <img src="/presenter.jpg" alt="Presenter" className="avatar" />
          <div>
            <div className="brand-name">DUNIYA UNSEEN</div>
            <div className="brand-tag">Beyond What You Know</div>
          </div>
        </div>
        <nav>
          <NavLink to="/" end>Dashboard</NavLink>
          <NavLink to="/topics">Discover Stories</NavLink>
          <NavLink to="/scripts">Scripts</NavLink>
        </nav>
        <div className="side-foot">
          <div>{user.name || user.email}</div>
          <div className="muted">{user.role}</div>
          <button className="link" onClick={logout}>Sign out</button>
        </div>
      </aside>
      <main className="main"><Outlet /></main>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="topics" element={<Topics />} />
        <Route path="topics/:id" element={<TopicPage />} />
        <Route path="scripts" element={<Scripts />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
