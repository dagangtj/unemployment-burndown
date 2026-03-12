import { WifiOff } from 'lucide-react'

export default function OfflineBanner() {
  return (
    <div
      className="sticky top-0 z-[70] flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium"
      role="alert"
      style={{ backgroundColor: '#ef4444', color: '#fff' }}
    >
      <WifiOff className="w-4 h-4" />
      <span>You're offline — changes won't be saved until your connection is restored</span>
    </div>
  )
}
