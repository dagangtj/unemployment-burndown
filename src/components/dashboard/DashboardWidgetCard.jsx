import { ExternalLink, X } from 'lucide-react'
import ErrorBoundary from '../common/ErrorBoundary'

export default function DashboardWidgetCard({ widget, onUnpin, onNavigate, children }) {
  const Icon = widget.icon
  const href = widget.path + widget.anchor

  return (
    <div className="theme-card rounded-xl border overflow-hidden flex flex-col">
      {/* Title bar */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        <Icon size={15} style={{ color: 'var(--accent-blue)' }} className="flex-shrink-0" />
        <span className="text-xs font-semibold uppercase tracking-wider flex-1 truncate" style={{ color: 'var(--text-secondary)' }}>
          {widget.label}
        </span>
        <button
          onClick={() => onNavigate(href)}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors flex-shrink-0"
          style={{ color: 'var(--accent-blue)' }}
          title={`Go to ${widget.label}`}
        >
          <ExternalLink size={11} />
          View
        </button>
        <button
          onClick={() => onUnpin(widget.id)}
          className="p-1 rounded transition-colors flex-shrink-0"
          style={{ color: 'var(--text-muted)' }}
          title="Remove from dashboard"
        >
          <X size={14} />
        </button>
      </div>

      {/* Widget content */}
      <div className="p-4 overflow-auto max-h-[600px]">
        <ErrorBoundary level="component">
          {children}
        </ErrorBoundary>
      </div>
    </div>
  )
}
