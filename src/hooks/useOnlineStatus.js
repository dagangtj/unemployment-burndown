import { useState, useEffect, useCallback, useRef } from 'react'

/**
 * Tracks browser online/offline status via navigator.onLine and window events.
 * Returns { isOnline, wasOffline } where wasOffline briefly stays true after
 * reconnection so consumers can show a "back online" message.
 */
export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [wasOffline, setWasOffline] = useState(false)
  const wasOfflineTimer = useRef(null)

  const goOnline = useCallback(() => {
    setIsOnline(true)
    setWasOffline(true)
    // Clear "back online" flag after 4 seconds
    clearTimeout(wasOfflineTimer.current)
    wasOfflineTimer.current = setTimeout(() => setWasOffline(false), 4000)
  }, [])

  const goOffline = useCallback(() => {
    setIsOnline(false)
    setWasOffline(false)
    clearTimeout(wasOfflineTimer.current)
  }, [])

  useEffect(() => {
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
      clearTimeout(wasOfflineTimer.current)
    }
  }, [goOnline, goOffline])

  return { isOnline, wasOffline }
}
