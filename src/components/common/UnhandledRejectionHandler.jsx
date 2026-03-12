import { useEffect } from 'react'
import { useToast } from '../../context/ToastContext.jsx'

/**
 * Listens for unhandled promise rejections and surfaces them as toast
 * notifications. Must be rendered inside ToastProvider.
 *
 * Works alongside the global console.error listener in main.jsx — that one
 * logs everything; this one gives the user a visible heads-up for async
 * failures that slipped past .catch() chains.
 */
export default function UnhandledRejectionHandler() {
  const { error: showError } = useToast()

  useEffect(() => {
    function handleRejection(event) {
      const reason = event.reason
      const message =
        reason instanceof Error
          ? reason.message
          : typeof reason === 'string'
            ? reason
            : 'An unexpected error occurred'

      showError('Something went wrong', message)
    }

    window.addEventListener('unhandledrejection', handleRejection)
    return () => window.removeEventListener('unhandledrejection', handleRejection)
  }, [showError])

  return null
}
