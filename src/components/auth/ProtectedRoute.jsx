import { Navigate, useLocation } from 'react-router-dom'

/**
 * Route-level auth guard. Wraps route elements to enforce authentication
 * and optional role-based access control.
 *
 * @param {object}  props
 * @param {object}  props.user       - Current user object (null if unauthenticated)
 * @param {string}  [props.requiredRole] - Optional role gate: 'superAdmin'
 * @param {React.ReactNode} props.children - Route element to render if authorized
 */
export default function ProtectedRoute({ user, requiredRole, children }) {
  const location = useLocation()

  if (!user) {
    return <Navigate to="/" state={{ from: location }} replace />
  }

  if (requiredRole === 'superAdmin' && !user.isSuperAdmin) {
    return <Navigate to="/" replace />
  }

  return children
}
