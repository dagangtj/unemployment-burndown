import { useState, useEffect, useCallback } from 'react'

/**
 * Tracks browser online/offline status via navigator.onLine and window events.
 * Returns { online, wasOffline } where wasOffline briefly stays true after
 * reconnecting so the UI can show a "back online" message.
 */
export function useOnlineStatus() {
  const [online, setOnline] = useState(navigator.onLine)
  const [wasOffline, setWasOffline] = useState(false)

  const goOnline = useCallback(() => {
    setOnline(true)
    setWasOffline(true)
    // Clear "back online" indicator after 3 seconds
    setTimeout(() => setWasOffline(false), 3000)
  }, [])

  const goOffline = useCallback(() => {
    setOnline(false)
    setWasOffline(false)
  }, [])

  useEffect(() => {
    const goOnline = () => setIsOnline(true)
    const goOffline = () => setIsOnline(false)

    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)

    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  return { online, wasOffline }
}
