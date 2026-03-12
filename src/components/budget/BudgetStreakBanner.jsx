import { useEffect, useRef } from 'react'
import { Flame, Award } from 'lucide-react'
import { useToast } from '../../context/ToastContext'

const MILESTONE_LABELS = {
  2: '2 months',
  3: '3 months',
  6: '6 months',
  12: '1 year',
  24: '2 years',
}

export default function BudgetStreakBanner({
  currentStreak,
  bestStreak,
  milestones,
  newMilestones,
  onAcknowledgeMilestones,
}) {
  const toast = useToast()
  const toastedRef = useRef(false)

  // Fire toasts for newly reached milestones (once)
  useEffect(() => {
    if (newMilestones.length === 0 || toastedRef.current) return
    toastedRef.current = true
    for (const m of newMilestones) {
      toast.success(`${MILESTONE_LABELS[m] || m + ' months'} on budget — keep it up!`)
    }
    onAcknowledgeMilestones(newMilestones)
  }, [newMilestones]) // eslint-disable-line react-hooks/exhaustive-deps

  const isActive = currentStreak > 0
  const accentColor = isActive ? 'var(--accent-emerald)' : 'var(--text-muted)'

  return (
    <div
      className="rounded-xl border p-4 flex items-center gap-4"
      style={{
        background: isActive
          ? 'color-mix(in srgb, var(--accent-emerald) 8%, var(--bg-card))'
          : 'var(--bg-card)',
        borderColor: isActive ? 'var(--accent-emerald)' : 'var(--border-subtle)',
      }}
    >
      <div className="flex-shrink-0" style={{ color: accentColor }}>
        <Flame size={28} strokeWidth={1.75} />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold tabular-nums" style={{ color: accentColor }}>
            {currentStreak}
          </span>
          <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            {currentStreak === 1 ? 'month' : 'months'} on budget
          </span>
        </div>

        {bestStreak > currentStreak && (
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Best: {bestStreak} months
          </p>
        )}

        {milestones.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {milestones.map(m => (
              <span
                key={m}
                className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full"
                style={{
                  background: 'color-mix(in srgb, var(--accent-amber) 15%, var(--bg-card))',
                  color: 'var(--accent-amber)',
                }}
              >
                <Award size={10} strokeWidth={2} />
                {MILESTONE_LABELS[m] || `${m}mo`}
              </span>
            ))}
          </div>
        )}
      </div>

      {currentStreak === 0 && (
        <p className="text-xs max-w-[160px] text-right" style={{ color: 'var(--text-muted)' }}>
          Stay within budget this month to start your streak
        </p>
      )}
    </div>
  )
}
