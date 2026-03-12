import { WifiOff, Wifi } from 'lucide-react'

export default function OfflineBanner({ isOnline, wasOffline }) {
  if (isOnline && !wasOffline) return null

  const isReconnected = isOnline && wasOffline

  return (
    <div
      className="sticky top-0 z-[60] flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium transition-colors duration-300"
      style={{
        backgroundColor: isReconnected ? 'var(--accent-emerald)' : 'var(--accent-amber)',
        color: isReconnected ? '#064e3b' : '#78350f',
      }}
      role="alert"
      aria-live="assertive"
    >
      {isReconnected ? (
        <>
          <Wifi size={16} />
          <span>Back online — your changes will sync automatically</span>
        </>
      ) : (
        <>
          <WifiOff size={16} />
          <span>You're offline — changes won't be saved until you reconnect</span>
        </>
      )}
    </div>
  )
}
