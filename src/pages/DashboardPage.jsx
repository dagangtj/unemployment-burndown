import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import usePersistedState from '../hooks/usePersistedState'
import SectionCard from '../components/layout/SectionCard'
import {
  LayoutDashboard, Plus, X, ExternalLink, GripVertical,
  Home, CreditCard, Briefcase, PiggyBank, Target, BarChart3,
  ClipboardList, DollarSign, TrendingUp, Shield, Wallet,
  Heart, Zap, ShoppingCart, Receipt, Building, Wrench,
  Landmark, LineChart,
} from 'lucide-react'

// Registry of all pinnable widgets — each maps to a real section in the app
const WIDGET_REGISTRY = [
  // Burndown page sections
  { id: 'runway',            label: 'Runway Banner',          page: 'Burndown',      path: '/',              anchor: '#sec-runway',          icon: Home,         category: 'Burndown' },
  { id: 'chart',             label: 'Burndown Chart',         page: 'Burndown',      path: '/',              anchor: '#sec-chart',           icon: LineChart,    category: 'Burndown' },
  { id: 'savings',           label: 'Savings',                page: 'Burndown',      path: '/',              anchor: '#sec-savings',         icon: DollarSign,   category: 'Burndown' },
  { id: 'unemployment',      label: 'Unemployment Benefits',  page: 'Burndown',      path: '/',              anchor: '#sec-unemployment',    icon: Shield,       category: 'Burndown' },
  { id: 'expenses',          label: 'Expenses',               page: 'Burndown',      path: '/',              anchor: '#sec-expenses',        icon: Receipt,      category: 'Burndown' },
  { id: 'healthInsurance',   label: 'Health Insurance',       page: 'Burndown',      path: '/',              anchor: '#sec-healthinsurance',  icon: Heart,        category: 'Burndown' },
  { id: 'subscriptions',     label: 'Subscriptions',          page: 'Burndown',      path: '/',              anchor: '#sec-subscriptions',   icon: Zap,          category: 'Burndown' },
  { id: 'creditCards',       label: 'Credit Cards',           page: 'Burndown',      path: '/',              anchor: '#sec-creditcards',     icon: CreditCard,   category: 'Burndown' },
  { id: 'investments',       label: 'Investments',            page: 'Burndown',      path: '/',              anchor: '#sec-investments',     icon: TrendingUp,   category: 'Burndown' },
  { id: 'onetimes',          label: 'One-Time Expenses',      page: 'Burndown',      path: '/',              anchor: '#sec-onetimes',        icon: ShoppingCart,  category: 'Burndown' },
  { id: 'onetimePurchases',  label: 'One-Time Purchases',     page: 'Burndown',      path: '/',              anchor: '#sec-onetimepurchases', icon: ShoppingCart, category: 'Burndown' },
  { id: 'onetimeIncome',     label: 'One-Time Income',        page: 'Burndown',      path: '/',              anchor: '#sec-onetimeincome',   icon: DollarSign,   category: 'Burndown' },
  { id: 'monthlyIncome',     label: 'Monthly Income',         page: 'Burndown',      path: '/',              anchor: '#sec-monthlyincome',   icon: Wallet,       category: 'Burndown' },
  { id: 'assets',            label: 'Assets',                 page: 'Burndown',      path: '/',              anchor: '#sec-assets',          icon: Building,     category: 'Burndown' },
  { id: 'properties',        label: 'Properties',             page: 'Burndown',      path: '/',              anchor: '#sec-properties',      icon: Building,     category: 'Burndown' },
  { id: 'homeImprovements',  label: 'Home Improvements',      page: 'Burndown',      path: '/',              anchor: '#sec-homeimprovements', icon: Wrench,      category: 'Burndown' },
  { id: 'whatif',            label: 'What-If Scenarios',      page: 'Burndown',      path: '/',              anchor: '#sec-whatif',          icon: Zap,          category: 'Burndown' },
  { id: 'plaid',             label: 'Connected Accounts',     page: 'Burndown',      path: '/',              anchor: '#sec-plaid',           icon: Landmark,     category: 'Burndown' },

  // Other pages
  { id: 'transactions',      label: 'Transactions',           page: 'Transactions',  path: '/credit-cards',  anchor: '',                     icon: CreditCard,   category: 'Transactions' },
  { id: 'jobScenarios',      label: 'Job Scenarios',          page: 'Job Scenarios', path: '/job-scenarios', anchor: '',                     icon: Briefcase,    category: 'Jobs' },
  { id: 'retirement',        label: 'Retirement',             page: 'Retirement',    path: '/retirement',    anchor: '',                     icon: PiggyBank,    category: 'Retirement' },
  { id: 'goals',             label: 'Goals',                  page: 'Goals',         path: '/goals',         anchor: '',                     icon: Target,       category: 'Goals' },
  { id: 'analysis',          label: 'Analysis',               page: 'Analysis',      path: '/analysis',      anchor: '',                     icon: BarChart3,    category: 'Analysis' },
  { id: 'budget',            label: 'Budget',                 page: 'Budget',        path: '/budget',        anchor: '',                     icon: ClipboardList, category: 'Budget' },
]

const CATEGORIES = [...new Set(WIDGET_REGISTRY.map(w => w.category))]

export default function DashboardPage() {
  const navigate = useNavigate()
  const [pinnedIds, setPinnedIds] = usePersistedState('dashboard-pinned-widgets', [])
  const [showPicker, setShowPicker] = useState(false)
  const [filterCategory, setFilterCategory] = useState(null)

  const pinnedWidgets = useMemo(
    () => pinnedIds.map(id => WIDGET_REGISTRY.find(w => w.id === id)).filter(Boolean),
    [pinnedIds],
  )

  const unpinnedWidgets = useMemo(
    () => WIDGET_REGISTRY.filter(w => !pinnedIds.includes(w.id)),
    [pinnedIds],
  )

  const filteredUnpinned = filterCategory
    ? unpinnedWidgets.filter(w => w.category === filterCategory)
    : unpinnedWidgets

  function pinWidget(id) {
    setPinnedIds(prev => [...prev, id])
  }

  function unpinWidget(id) {
    setPinnedIds(prev => prev.filter(p => p !== id))
  }

  function moveWidget(id, direction) {
    setPinnedIds(prev => {
      const idx = prev.indexOf(id)
      if (idx < 0) return prev
      const newIdx = idx + direction
      if (newIdx < 0 || newIdx >= prev.length) return prev
      const next = [...prev]
      ;[next[idx], next[newIdx]] = [next[newIdx], next[idx]]
      return next
    })
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-6 main-bottom-pad space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <LayoutDashboard size={24} style={{ color: 'var(--accent-blue)' }} />
          <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Dashboard
          </h1>
          {pinnedWidgets.length > 0 && (
            <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}>
              {pinnedWidgets.length} pinned
            </span>
          )}
        </div>
        <button
          onClick={() => setShowPicker(!showPicker)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
          style={{
            background: showPicker ? 'var(--accent-blue)' : 'var(--bg-tertiary)',
            color: showPicker ? '#fff' : 'var(--text-secondary)',
          }}
        >
          <Plus size={16} />
          Add Widget
        </button>
      </div>

      {/* Widget picker */}
      {showPicker && (
        <SectionCard title="Available Widgets">
          <div className="flex flex-wrap gap-1.5 mb-3">
            <button
              onClick={() => setFilterCategory(null)}
              className="px-2.5 py-1 rounded-full text-xs font-medium transition-colors"
              style={{
                background: !filterCategory ? 'var(--accent-blue)' : 'var(--bg-tertiary)',
                color: !filterCategory ? '#fff' : 'var(--text-muted)',
              }}
            >
              All
            </button>
            {CATEGORIES.map(cat => (
              <button
                key={cat}
                onClick={() => setFilterCategory(cat === filterCategory ? null : cat)}
                className="px-2.5 py-1 rounded-full text-xs font-medium transition-colors"
                style={{
                  background: filterCategory === cat ? 'var(--accent-blue)' : 'var(--bg-tertiary)',
                  color: filterCategory === cat ? '#fff' : 'var(--text-muted)',
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredUnpinned.length === 0 ? (
            <p className="text-sm py-4 text-center" style={{ color: 'var(--text-muted)' }}>
              {unpinnedWidgets.length === 0 ? 'All widgets are pinned!' : 'No widgets in this category.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredUnpinned.map(w => {
                const Icon = w.icon
                return (
                  <button
                    key={w.id}
                    onClick={() => pinWidget(w.id)}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors"
                    style={{ background: 'var(--bg-secondary)' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-tertiary)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'var(--bg-secondary)'}
                  >
                    <Icon size={16} style={{ color: 'var(--accent-blue)' }} className="flex-shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>{w.label}</div>
                      <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{w.page}</div>
                    </div>
                    <Plus size={14} className="ml-auto flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
                  </button>
                )
              })}
            </div>
          )}
        </SectionCard>
      )}

      {/* Pinned widgets */}
      {pinnedWidgets.length === 0 && !showPicker ? (
        <SectionCard>
          <div className="text-center py-12">
            <LayoutDashboard size={40} className="mx-auto mb-3" style={{ color: 'var(--text-muted)', opacity: 0.5 }} />
            <h3 className="text-base font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
              No widgets pinned yet
            </h3>
            <p className="text-sm mb-4" style={{ color: 'var(--text-muted)' }}>
              Pin components from anywhere in the app to create your custom dashboard view.
            </p>
            <button
              onClick={() => setShowPicker(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              style={{ background: 'var(--accent-blue)', color: '#fff' }}
            >
              <Plus size={16} />
              Add Your First Widget
            </button>
          </div>
        </SectionCard>
      ) : (
        <div className="space-y-3">
          {pinnedWidgets.map((w, idx) => {
            const Icon = w.icon
            const href = w.path + w.anchor
            return (
              <SectionCard key={w.id}>
                <div className="flex items-center gap-3">
                  {/* Reorder grip */}
                  <div className="flex flex-col gap-0.5 flex-shrink-0">
                    <button
                      onClick={() => moveWidget(w.id, -1)}
                      disabled={idx === 0}
                      className="p-0.5 rounded transition-colors disabled:opacity-20"
                      style={{ color: 'var(--text-muted)' }}
                      title="Move up"
                    >
                      <GripVertical size={14} />
                    </button>
                  </div>

                  {/* Icon */}
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ background: 'var(--bg-tertiary)' }}
                  >
                    <Icon size={18} style={{ color: 'var(--accent-blue)' }} />
                  </div>

                  {/* Label + page info */}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {w.label}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {w.page} page
                    </div>
                  </div>

                  {/* Go-to link */}
                  <button
                    onClick={() => navigate(href)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex-shrink-0"
                    style={{ background: 'var(--bg-tertiary)', color: 'var(--accent-blue)' }}
                    title={`Go to ${w.label}`}
                  >
                    <ExternalLink size={13} />
                    Go to view
                  </button>

                  {/* Unpin */}
                  <button
                    onClick={() => unpinWidget(w.id)}
                    className="p-1.5 rounded-lg transition-colors flex-shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                    title="Unpin widget"
                  >
                    <X size={16} />
                  </button>
                </div>
              </SectionCard>
            )
          })}
        </div>
      )}
    </main>
  )
}
