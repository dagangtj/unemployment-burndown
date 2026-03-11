import { useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { getToken } from '../../utils/apiClient'

/**
 * Defense-in-depth auth guard. If the session token disappears mid-session
 * (e.g. sessionStorage cleared by another tab, token manually removed),
 * this prevents a flash of empty/default data by rendering nothing and
 * triggering the logout flow so App() shows the login screen.
 */
export function ProtectedRoute({ children, onAuthLost }) {
  const hasToken = !!getToken()

  useEffect(() => {
    if (!hasToken && onAuthLost) {
      onAuthLost()
    }
  }, [hasToken, onAuthLost])

  if (!hasToken) return null
  return children
}

/**
 * Route guard for superadmin-only pages (/admin, /admin/tools).
 * Redirects non-admin users to the home page.
 */
export function AdminRoute({ children, user, onAuthLost }) {
  const hasToken = !!getToken()

  useEffect(() => {
    if (!hasToken && onAuthLost) {
      onAuthLost()
    }
  }, [hasToken, onAuthLost])

  if (!hasToken) return null
  if (!user?.isSuperAdmin) return <Navigate to="/" replace />
  return children
}
