import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

/**
 * Route guard that redirects unauthenticated users to the login screen.
 * Preserves the attempted URL so users can be redirected back after login.
 *
 * Usage as a layout route (wraps child routes via Outlet):
 *   <Route element={<ProtectedRoute />}>
 *     <Route path="/dashboard" element={<Dashboard />} />
 *   </Route>
 *
 * Usage as a wrapper (wraps children directly):
 *   <ProtectedRoute><Dashboard /></ProtectedRoute>
 *
 * For admin-only routes, pass `requireAdmin` to also check `user.isSuperAdmin`.
 */
export default function ProtectedRoute({ requireAdmin, children }) {
  const { authed, user, loading } = useAuth()
  const location = useLocation()

  if (loading) return null

  if (!authed) {
    return <Navigate to="/" state={{ from: location }} replace />
  }

  if (requireAdmin && !user?.isSuperAdmin) {
    return <Navigate to="/" replace />
  }

  return children || <Outlet />
}
