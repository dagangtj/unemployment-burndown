import { Navigate, useLocation } from 'react-router-dom'

/**
 * Route guard that redirects unauthenticated users to the login screen.
 * Preserves the attempted URL so users can be redirected back after login.
 *
 * For admin-only routes, pass `requireAdmin` to also check `user.isSuperAdmin`.
 */
export default function ProtectedRoute({ authed, user, loading, requireAdmin, children }) {
  const location = useLocation()

  if (loading) return null

  if (!authed) {
    // Navigate to "/" (which shows LoginScreen) with the return path in state
    return <Navigate to="/" state={{ from: location }} replace />
  }

  if (requireAdmin && !user?.isSuperAdmin) {
    return <Navigate to="/" replace />
  }

  return children
}
