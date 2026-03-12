import { useState } from 'react'
import { formatCurrency } from '../../utils/formatters'
import { matchesPersonFilter } from '../../utils/personFilter'
import { useDragReorder } from '../../hooks/useDragReorder'
import DragHandle from '../layout/DragHandle'
import AssigneeSelect from '../people/AssigneeSelect'
import CommentButton from '../comments/CommentButton'
import CurrencyInput from './CurrencyInput'
import ConfirmDeleteModal from '../common/ConfirmDeleteModal'
import { SkeletonLine, SkeletonStyles } from '../common/Skeleton'

function SavingsPanelSkeleton() {
  return (
    <div className="space-y-3" data-testid="savings-panel-skeleton">
      <SkeletonStyles />
      {[1, 2, 3].map(i => (
        <div key={i} className="flex items-center gap-3 py-1">
          <SkeletonLine width="1.25rem" height="1.25rem" style={{ borderRadius: '0.375rem', flexShrink: 0 }} />
          <SkeletonLine width="1.75rem" height="1.1rem" style={{ borderRadius: '0.75rem', flexShrink: 0 }} />
          <SkeletonLine height="2.25rem" style={{ borderRadius: '0.5rem', flex: 1 }} />
          <SkeletonLine width="8rem" height="2.25rem" style={{ borderRadius: '0.5rem', flexShrink: 0 }} />
          <SkeletonLine width="6.5rem" height="2.25rem" style={{ borderRadius: '0.5rem', flexShrink: 0 }} />
        </div>
      ))}
      <SkeletonLine width="100%" height="2.25rem" style={{ borderRadius: '0.5rem' }} />
      <div className="rounded-lg px-4 py-3 flex items-center justify-between" style={{ background: 'var(--bg-input)' }}>
        <SkeletonLine width="8rem" height="0.75rem" />
        <SkeletonLine width="5rem" height="1.5rem" />
      </div>
    </div>
  )
}

function TrashIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
      <path fillRule="evenodd" d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 00-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 101.5.06l.3-7.5z" clipRule="evenodd" />
    </svg>
  )
}

function LinkIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-3 h-3">
      <path fillRule="evenodd" d="M8.914 6.025a.75.75 0 0 1 1.06 0 3.5 3.5 0 0 1 0 4.95l-2 2a3.5 3.5 0 0 1-4.95-4.95l1.25-1.25a.75.75 0 0 1 1.06 1.06l-1.25 1.25a2 2 0 1 0 2.83 2.83l2-2a2 2 0 0 0 0-2.83.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
      <path fillRule="evenodd" d="M7.086 9.975a.75.75 0 0 1-1.06 0 3.5 3.5 0 0 1 0-4.95l2-2a3.5 3.5 0 0 1 4.95 4.95l-1.25 1.25a.75.75 0 0 1-1.06-1.06l1.25-1.25a2 2 0 1 0-2.83-2.83l-2 2a2 2 0 0 0 0 2.83.75.75 0 0 1 0 1.06Z" clipRule="evenodd" />
    </svg>
  )
}

function formatSyncTime(iso) {
  if (!iso) return null
  const d = new Date(iso)
  const now = new Date()
  const diff = Math.round((now - d) / 60000)
  if (diff < 1) return 'Just now'
  if (diff < 60) return `${diff}m ago`
  if (diff < 1440) return `${Math.round(diff / 60)}h ago`
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function lookupInstitution(plaidLinkedItems, plaidAccountId) {
  if (!plaidLinkedItems || !plaidAccountId) return null
  for (const item of plaidLinkedItems) {
    if (item.accounts?.some(a => a.id === plaidAccountId || a.account_id === plaidAccountId)) {
      return { name: item.institutionName, connectedBy: item.connectedBy }
    }
  }
  return null
}

export default function SavingsPanel({ accounts, onChange, people = [], filterPersonId = null, plaidLinkedItems = [], loading = false, monthlyEssentialExpenses = 0 }) {
  const { dragHandleProps, getItemProps, draggingId, overedId } = useDragReorder(accounts, onChange)
  const [expandedIds, setExpandedIds] = useState(new Set())
  const [pendingDeleteId, setPendingDeleteId] = useState(null)

  if (loading) return <SavingsPanelSkeleton />

  const hasAnyPlaid = accounts.some(a => a.plaidAccountId)

  function toggleExpanded(id) {
    setExpandedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function updateAccount(id, field, val) {
    onChange(accounts.map(a => a.id === id ? { ...a, [field]: val } : a))
  }

  function toggleAccount(id) {
    onChange(accounts.map(a => a.id === id ? { ...a, active: a.active === false ? true : false } : a))
  }

  function deleteAccount(id) {
    onChange(accounts.filter(a => a.id !== id))
  }

  function addAccount() {
    onChange([...accounts, {
      id: crypto.randomUUID(),
      name: 'New Account',
      amount: 0,
      active: true,
      assignedTo: null,
      description: '',
      balanceDate: new Date().toISOString().slice(0, 10),
      isEmergencyFund: false,
    }])
  }

  const total = accounts
    .filter(a => a.active !== false)
    .reduce((sum, a) => sum + (Number(a.amount) || 0), 0)

  return (
    <div className="space-y-3">
      {/* Column headers — desktop only */}
      <div
        className="hidden sm:grid items-center gap-2 text-xs uppercase tracking-wider font-semibold px-1"
        style={{ gridTemplateColumns: '20px 32px 1fr 130px 100px 32px 32px 32px', color: 'var(--text-secondary)' }}
      >
        <span></span>
        <span></span>
        <span>Account / Source</span>
        <span>Balance</span>
        <span>As of</span>
        <span></span>
        <span></span>
        <span></span>
      </div>

      {/* Empty state */}
      {accounts.length === 0 && (
        <div
          className="rounded-lg px-4 py-8 text-center"
          style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
        >
          <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            No savings accounts added yet
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            Add your savings accounts to track your financial runway.
          </p>
        </div>
      )}

      {/* Account rows */}
      <div className="space-y-2">
        {accounts.map(account => {
          const isActive = account.active !== false
          const dimmed = filterPersonId && !matchesPersonFilter(account.assignedTo, filterPersonId)
          const isPlaid = !!account.plaidAccountId
          const institution = isPlaid ? lookupInstitution(plaidLinkedItems, account.plaidAccountId) : null
          return (
            <div
              key={account.id}
              className={`row-savings-sm flex flex-col gap-2 sm:grid sm:items-center rounded-lg transition-all ${
                draggingId === account.id ? 'opacity-40' : ''
              } ${
                overedId === account.id && draggingId !== account.id
                  ? 'ring-2 ring-blue-500/50 ring-inset'
                  : ''
              } ${!isActive ? 'opacity-50' : ''} ${dimmed ? 'opacity-25' : ''}`}
              {...getItemProps(account.id)}
            >
              {/* Subrow 1: drag · toggle · name (+ Plaid badge) */}
              <div className="flex items-center gap-2 sm:contents">
                <div
                  className="transition-colors flex items-center justify-center select-none flex-shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                  onMouseEnter={e => e.currentTarget.style.color = 'var(--text-secondary)'}
                  onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                  {...dragHandleProps(account.id)}
                >
                  <DragHandle />
                </div>
                <button
                  type="button"
                  onClick={() => toggleAccount(account.id)}
                  title={isActive ? 'Exclude from total' : 'Include in total'}
                  className={`w-8 h-5 rounded-full transition-colors flex-shrink-0 cursor-pointer p-0.5 ${
                    isActive ? 'bg-blue-500' : ''
                  }`}
                  style={!isActive ? { backgroundColor: 'var(--bg-input)' } : {}}
                >
                  <span
                    className={`block w-4 h-4 rounded-full shadow transition-transform ${
                      isActive ? 'translate-x-3' : 'translate-x-0'
                    }`}
                    style={{ backgroundColor: 'var(--text-primary)' }}
                  />
                </button>
                <div className="flex-1 min-w-0 flex items-center gap-2">
                  <input
                    type="text"
                    value={account.name}
                    onChange={e => updateAccount(account.id, 'name', e.target.value)}
                    className="flex-1 min-w-0 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500/60"
                    style={{
                      background: 'var(--bg-page)',
                      border: '1px solid var(--border-input)',
                      color: 'var(--text-primary)',
                    }}
                    placeholder="e.g. Chase Checking"
                  />
                  <button
                    type="button"
                    onClick={() => updateAccount(account.id, 'isEmergencyFund', !account.isEmergencyFund)}
                    title={account.isEmergencyFund ? 'Remove from emergency fund' : 'Mark as emergency fund'}
                    className="flex-shrink-0 p-0.5 transition-colors"
                    style={{ color: account.isEmergencyFund ? 'var(--accent-amber, #f59e0b)' : 'var(--text-faint, #6b7280)' }}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                      <path fillRule="evenodd" d="M9.661 2.237a.531.531 0 0 1 .678 0 11.947 11.947 0 0 0 7.078 2.749.5.5 0 0 1 .479.425c.069.52.104 1.05.104 1.59 0 5.162-3.26 9.563-7.834 11.256a.48.48 0 0 1-.332 0C5.26 16.564 2 12.163 2 7c0-.54.035-1.07.104-1.59a.5.5 0 0 1 .48-.425 11.947 11.947 0 0 0 7.077-2.75Z" clipRule="evenodd" />
                    </svg>
                  </button>
                  {isPlaid && (
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full flex-shrink-0 whitespace-nowrap"
                      style={{
                        background: 'color-mix(in srgb, var(--accent-emerald, #10b981) 12%, transparent)',
                        color: 'var(--accent-emerald, #10b981)',
                        border: '1px solid color-mix(in srgb, var(--accent-emerald, #10b981) 25%, transparent)',
                      }}
                      title={institution?.name ? `Synced from ${institution.name}` : 'Synced via Plaid'}
                    >
                      <LinkIcon />
                      {institution?.name || 'Synced'}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleExpanded(account.id)}
                    className="flex-shrink-0 p-0.5 transition-colors"
                    style={{ color: account.description ? 'var(--accent-blue, #3b82f6)' : 'var(--text-faint, #6b7280)' }}
                    title={expandedIds.has(account.id) ? 'Hide notes' : 'Show notes'}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      className="w-4 h-4 transition-transform"
                      style={{ transform: expandedIds.has(account.id) ? 'rotate(180deg)' : 'rotate(0deg)' }}
                    >
                      <path fillRule="evenodd" d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                    </svg>
                  </button>
                </div>
              </div>
              {/* Subrow 2: amount · date · assignee · comment · trash */}
              <div className="flex items-center gap-2 sm:contents">
                {isPlaid ? (
                  <div
                    className="flex-1 sm:flex-none flex items-center rounded-lg px-2 py-2"
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                    }}
                    title="Balance synced automatically via Plaid"
                  >
                    <span className="text-sm mr-1" style={{ color: 'var(--text-muted)' }}>$</span>
                    <span className="text-sm tabular-nums" style={{ color: 'var(--text-primary)' }}>
                      {(Number(account.amount) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                ) : (
                  <div
                    className="flex-1 sm:flex-none flex items-center rounded-lg px-2 py-2 focus-within:ring-1 focus-within:ring-blue-500/60"
                    style={{
                      background: 'var(--bg-page)',
                      border: '1px solid var(--border-input)',
                    }}
                  >
                    <span className="text-sm mr-1" style={{ color: 'var(--text-muted)' }}>$</span>
                    <CurrencyInput
                      value={account.amount}
                      onChange={val => updateAccount(account.id, 'amount', val)}
                      className="bg-transparent text-sm w-full outline-none"
                      style={{ color: 'var(--text-primary)' }}
                      min="0"
                    />
                  </div>
                )}
                {/* Date column: sync time for Plaid, date picker for manual */}
                {isPlaid ? (
                  <span
                    className="text-[11px] tabular-nums whitespace-nowrap w-[100px] text-center"
                    style={{ color: 'var(--text-muted, #9ca3af)' }}
                    title={account.plaidLastSync ? new Date(account.plaidLastSync).toLocaleString() : ''}
                  >
                    {formatSyncTime(account.plaidLastSync) || '—'}
                  </span>
                ) : (
                  <input
                    type="date"
                    value={account.balanceDate || ''}
                    onChange={e => updateAccount(account.id, 'balanceDate', e.target.value)}
                    className="rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500/60 w-[100px]"
                    style={{
                      background: 'var(--bg-page)',
                      border: '1px solid var(--border-input)',
                      color: 'var(--text-primary)',
                    }}
                    title="Date of this balance"
                  />
                )}
                <AssigneeSelect
                  people={people}
                  value={account.assignedTo ?? null}
                  onChange={val => updateAccount(account.id, 'assignedTo', val)}
                />
                <CommentButton itemId={`account_${account.id}`} label={account.name || 'Account'} />
                <button
                  onClick={() => setPendingDeleteId(account.id)}
                  className="transition-colors flex items-center justify-center"
                  style={{ color: 'var(--text-muted)' }}
                  onMouseEnter={e => e.currentTarget.style.color = '#f87171'}
                  onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                  title="Remove account"
                >
                  <TrashIcon />
                </button>
              </div>
              {/* Description / notes + connected-by info (shown when expanded) */}
              {expandedIds.has(account.id) && (
                <div className="sm:col-span-8">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={account.description || ''}
                      onChange={e => updateAccount(account.id, 'description', e.target.value)}
                      className="flex-1 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500/60"
                      style={{
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                      placeholder="Add a note..."
                    />
                    {isPlaid && institution?.connectedBy && (
                      <span className="text-[10px] whitespace-nowrap flex-shrink-0" style={{ color: 'var(--text-faint, #6b7280)' }}>
                        connected by {institution.connectedBy}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <button
        onClick={addAccount}
        className="w-full py-2 rounded-lg border border-dashed text-sm transition-colors"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
        onMouseEnter={e => {
          e.currentTarget.style.borderColor = 'var(--accent-blue)'
          e.currentTarget.style.color = 'var(--accent-blue)'
        }}
        onMouseLeave={e => {
          e.currentTarget.style.borderColor = 'var(--border-subtle)'
          e.currentTarget.style.color = 'var(--text-muted)'
        }}
      >
        + Add Account
      </button>

      <div
        className="rounded-lg px-4 py-3 flex items-center justify-between"
        style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
      >
        <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>Total Cash Available</span>
        <span className="text-2xl font-bold sensitive" style={{ color: 'var(--text-primary)' }}>{formatCurrency(total)}</span>
      </div>

      {/* Emergency Fund Summary */}
      {(() => {
        const efAccounts = accounts.filter(a => a.isEmergencyFund && a.active !== false)
        const efTotal = efAccounts.reduce((sum, a) => sum + (Number(a.amount) || 0), 0)
        if (efAccounts.length === 0) return null
        const monthsCovered = monthlyEssentialExpenses > 0
          ? efTotal / monthlyEssentialExpenses
          : null
        const recommendedMonths = 6
        const progressPct = monthsCovered !== null
          ? Math.min(100, (monthsCovered / recommendedMonths) * 100)
          : 0
        const isHealthy = monthsCovered !== null && monthsCovered >= 3
        const isCritical = monthsCovered !== null && monthsCovered < 1
        const barColor = isCritical
          ? 'var(--chart-red, #ef4444)'
          : isHealthy
            ? 'var(--accent-emerald, #10b981)'
            : 'var(--accent-amber, #f59e0b)'
        return (
          <div
            className="rounded-lg px-4 py-3 space-y-2"
            style={{
              background: 'color-mix(in srgb, var(--accent-amber, #f59e0b) 6%, var(--bg-input))',
              border: '1px solid color-mix(in srgb, var(--accent-amber, #f59e0b) 20%, var(--border-subtle))',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4" style={{ color: 'var(--accent-amber, #f59e0b)' }}>
                  <path fillRule="evenodd" d="M9.661 2.237a.531.531 0 0 1 .678 0 11.947 11.947 0 0 0 7.078 2.749.5.5 0 0 1 .479.425c.069.52.104 1.05.104 1.59 0 5.162-3.26 9.563-7.834 11.256a.48.48 0 0 1-.332 0C5.26 16.564 2 12.163 2 7c0-.54.035-1.07.104-1.59a.5.5 0 0 1 .48-.425 11.947 11.947 0 0 0 7.077-2.75Z" clipRule="evenodd" />
                </svg>
                <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>Emergency Fund</span>
              </div>
              <span className="text-lg font-bold sensitive" style={{ color: 'var(--text-primary)' }}>{formatCurrency(efTotal)}</span>
            </div>
            {monthsCovered !== null && (
              <>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-page)' }}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${progressPct}%`, background: barColor }}
                    />
                  </div>
                  <span className="text-xs font-medium tabular-nums whitespace-nowrap" style={{ color: barColor }}>
                    {monthsCovered.toFixed(1)} mo
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
                  <span>
                    {monthsCovered >= 6
                      ? 'Fully funded (6+ months of expenses)'
                      : monthsCovered >= 3
                        ? 'On track — aim for 6 months of expenses'
                        : monthsCovered >= 1
                          ? 'Below recommended 3-6 months of expenses'
                          : 'Critical — less than 1 month of expenses covered'}
                  </span>
                  <span className="tabular-nums">{formatCurrency(monthlyEssentialExpenses)}/mo</span>
                </div>
              </>
            )}
            {monthsCovered === null && (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Add essential expenses to see months of coverage
              </p>
            )}
          </div>
        )
      })()}

      {hasAnyPlaid && (
        <p className="text-xs" style={{ color: 'var(--text-faint, #6b7280)' }}>
          Some balances sync automatically via <strong>Plaid</strong>. Synced accounts update when you click Sync in the Connected Bank Accounts section.
        </p>
      )}

      {pendingDeleteId != null && (
        <ConfirmDeleteModal
          itemName={accounts.find(a => a.id === pendingDeleteId)?.name || 'this account'}
          onConfirm={() => { deleteAccount(pendingDeleteId); setPendingDeleteId(null) }}
          onCancel={() => setPendingDeleteId(null)}
        />
      )}
    </div>
  )
}
