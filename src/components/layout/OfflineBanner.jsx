import { WifiOff } from 'lucide-react'
import { useOnlineStatus } from '../../hooks/useOnlineStatus'

export default function OfflineBanner() {
  const isOnline = useOnlineStatus()

  if (isOnline) return null

  return (
    <div
      className="sticky top-0 z-[60] flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium"
      role="alert"
      style={{
        backgroundColor: 'var(--accent-red)',
        color: '#fff',
      }}
    >
      <WifiOff className="w-4 h-4" />
      <span>You are offline. Changes won't sync until your connection is restored.</span>
    </div>
  )
}
