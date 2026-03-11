import { Navigate, useLocation } from 'react-router-dom'
import AppLoadingSkeleton from '../common/AppLoadingSkeleton'

/**
 * Route-level auth guard. Redirects unauthenticated users to /login,
 * preserving the attempted URL so they can be sent back after login.
 */
export default function ProtectedRoute({ authed, loading, children }) {
  const location = useLocation()

  if (loading) return <AppLoadingSkeleton />

  if (!authed) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return children
}
