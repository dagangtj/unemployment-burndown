import { WifiOff, Wifi } from 'lucide-react'

/**
 * Sticky banner that shows when the user goes offline,
 * and briefly shows a "back online" confirmation when connectivity returns.
 */
export default function OfflineBanner({ online, wasOffline }) {
  if (online && !wasOffline) return null

  const isReconnected = online && wasOffline

  return (
    <div
      className="sticky top-0 z-[60] flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium transition-colors duration-300"
      style={{
        backgroundColor: isReconnected ? 'var(--accent-green, #22c55e)' : 'var(--accent-amber, #f59e0b)',
        color: isReconnected ? '#052e16' : '#78350f',
      }}
      role="alert"
      aria-live="assertive"
    >
      {isReconnected ? (
        <>
          <Wifi className="w-4 h-4" />
          <span>Back online — your changes will sync automatically</span>
        </>
      ) : (
        <>
          <WifiOff className="w-4 h-4" />
          <span>You&apos;re offline — changes will be saved when you reconnect</span>
        </>
      )}
    </div>
  )
}
