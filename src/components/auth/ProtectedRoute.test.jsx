import { render, screen } from '../../test/test-utils'
import { Routes, Route } from 'react-router-dom'
import ProtectedRoute from './ProtectedRoute'

// Mock useAuth since ProtectedRoute calls it internally
vi.mock('../../hooks/useAuth')
import { useAuth } from '../../hooks/useAuth'

describe('ProtectedRoute', () => {
  afterEach(() => vi.restoreAllMocks())

  it('renders children when authed', () => {
    useAuth.mockReturnValue({ authed: true, user: { id: '1' }, loading: false })
    window.history.pushState({}, '', '/dashboard')
    render(
      <Routes>
        <Route path="/dashboard" element={
          <ProtectedRoute>
            <div>Dashboard Content</div>
          </ProtectedRoute>
        } />
      </Routes>
    )
    expect(screen.getByText('Dashboard Content')).toBeInTheDocument()
  })

  it('redirects to / when not authed', () => {
    useAuth.mockReturnValue({ authed: false, user: null, loading: false })
    window.history.pushState({}, '', '/dashboard')
    render(
      <Routes>
        <Route path="/" element={<div>Login Page</div>} />
        <Route path="/dashboard" element={
          <ProtectedRoute>
            <div>Dashboard Content</div>
          </ProtectedRoute>
        } />
      </Routes>
    )
    expect(screen.queryByText('Dashboard Content')).not.toBeInTheDocument()
    expect(screen.getByText('Login Page')).toBeInTheDocument()
  })

  it('renders nothing while loading', () => {
    useAuth.mockReturnValue({ authed: false, user: null, loading: true })
    window.history.pushState({}, '', '/dashboard')
    const { container } = render(
      <Routes>
        <Route path="/dashboard" element={
          <ProtectedRoute>
            <div>Dashboard Content</div>
          </ProtectedRoute>
        } />
      </Routes>
    )
    expect(screen.queryByText('Dashboard Content')).not.toBeInTheDocument()
    expect(container.innerHTML).toBe('')
  })

  it('redirects non-admin users from admin routes', () => {
    useAuth.mockReturnValue({ authed: true, user: { id: '1' }, loading: false })
    window.history.pushState({}, '', '/admin')
    render(
      <Routes>
        <Route path="/" element={<div>Home</div>} />
        <Route path="/admin" element={
          <ProtectedRoute requireAdmin>
            <div>Admin Panel</div>
          </ProtectedRoute>
        } />
      </Routes>
    )
    expect(screen.queryByText('Admin Panel')).not.toBeInTheDocument()
    expect(screen.getByText('Home')).toBeInTheDocument()
  })

  it('allows superadmin users to access admin routes', () => {
    useAuth.mockReturnValue({ authed: true, user: { id: '1', isSuperAdmin: true }, loading: false })
    window.history.pushState({}, '', '/admin')
    render(
      <Routes>
        <Route path="/admin" element={
          <ProtectedRoute requireAdmin>
            <div>Admin Panel</div>
          </ProtectedRoute>
        } />
      </Routes>
    )
    expect(screen.getByText('Admin Panel')).toBeInTheDocument()
  })

  it('renders child routes via Outlet when used as layout route', () => {
    useAuth.mockReturnValue({ authed: true, user: { id: '1' }, loading: false })
    window.history.pushState({}, '', '/protected/nested')
    render(
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="/protected/nested" element={<div>Nested Content</div>} />
        </Route>
      </Routes>
    )
    expect(screen.getByText('Nested Content')).toBeInTheDocument()
  })

  it('redirects child routes via Outlet when not authed', () => {
    useAuth.mockReturnValue({ authed: false, user: null, loading: false })
    window.history.pushState({}, '', '/protected/nested')
    render(
      <Routes>
        <Route path="/" element={<div>Login Page</div>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/protected/nested" element={<div>Nested Content</div>} />
        </Route>
      </Routes>
    )
    expect(screen.queryByText('Nested Content')).not.toBeInTheDocument()
    expect(screen.getByText('Login Page')).toBeInTheDocument()
  })
})
