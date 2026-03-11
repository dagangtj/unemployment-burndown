import { useEffect } from 'react'
import { getToken } from '../../utils/apiClient'

/**
 * Route-level auth guard. Provides defense-in-depth by checking for a valid
 * session token independently of the top-level auth state in App.jsx.
 *
 * If the token has been cleared mid-session (e.g. by an expired refresh),
 * dispatches a custom event to notify useAuth, which resets auth state and
 * shows the login screen. The URL is preserved so the user returns to the
 * correct page after re-authenticating.
 */
export default function ProtectedRoute({ children }) {
  const hasToken = !!getToken()

  useEffect(() => {
    if (!hasToken) {
      window.dispatchEvent(new Event('burndown:auth-invalidated'))
    }
  }, [hasToken])

  if (!hasToken) {
    return null
  }

  return children
}
