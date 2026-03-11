import { Navigate, useLocation } from 'react-router-dom'
import { getToken } from '../../utils/apiClient'

/**
 * Route-level auth guard. Redirects to "/" (login screen) if the session
 * token is missing (e.g. expired or cleared by another tab).
 *
 * Pass `requireAdmin` to restrict access to superAdmin users.
 */
export default function ProtectedRoute({ children, requireAdmin, user }) {
  const location = useLocation()

  if (!getToken()) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  if (requireAdmin && !user?.isSuperAdmin) {
    return <Navigate to="/" replace />
  }

  return children
}
