import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import useDocumentTitle from '../hooks/useDocumentTitle'
import usePersistedState from '../hooks/usePersistedState'
import SectionCard from '../components/layout/SectionCard'
import DashboardWidgetCard from '../components/dashboard/DashboardWidgetCard'
import { WIDGET_ADAPTERS } from '../components/dashboard/widgetAdapters'
import {
  LayoutDashboard, Plus,
  Home, CreditCard, Briefcase, PiggyBank, Target, BarChart3,
  ClipboardList, DollarSign, TrendingUp, Shield, Wallet,
  Heart, Zap, ShoppingCart, Receipt, Building, Wrench,
  Landmark, LineChart, Flame,
} from 'lucide-react'

// Registry of all pinnable widgets — each maps to a real section in the app
// size: 'full' = spans 2 columns on lg screens, 'standard' = 1 column
const WIDGET_REGISTRY = [
  // Burndown page sections
  { id: 'runway',            label: 'Runway Banner',          page: 'Burndown',      path: '/',              anchor: '#sec-runway',           icon: Home,         category: 'Burndown',     size: 'full' },
  { id: 'chart',             label: 'Burndown Chart',         page: 'Burndown',      path: '/',              anchor: '#sec-chart',            icon: LineChart,    category: 'Burndown',     size: 'full' },
  { id: 'savings',           label: 'Savings',                page: 'Burndown',      path: '/',              anchor: '#sec-savings',          icon: DollarSign,   category: 'Burndown',     size: 'standard' },
  { id: 'unemployment',      label: 'Unemployment Benefits',  page: 'Burndown',      path: '/',              anchor: '#sec-unemployment',     icon: Shield,       category: 'Burndown',     size: 'standard' },
  { id: 'expenses',          label: 'Expenses',               page: 'Burndown',      path: '/',              anchor: '#sec-expenses',         icon: Receipt,      category: 'Burndown',     size: 'full' },
  { id: 'healthInsurance',   label: 'Health Insurance',       page: 'Burndown',      path: '/',              anchor: '#sec-healthinsurance',  icon: Heart,        category: 'Burndown',     size: 'standard' },
  { id: 'severance',         label: 'Severance Package',      page: 'Burndown',      path: '/',              anchor: '#sec-severance',        icon: Shield,       category: 'Burndown',     size: 'standard' },
  { id: 'subscriptions',     label: 'Subscriptions',          page: 'Burndown',      path: '/',              anchor: '#sec-subscriptions',    icon: Zap,          category: 'Burndown',     size: 'standard' },
  { id: 'creditCards',       label: 'Credit Cards',           page: 'Burndown',      path: '/',              anchor: '#sec-creditcards',      icon: CreditCard,   category: 'Burndown',     size: 'full' },
  { id: 'investments',       label: 'Investments',            page: 'Burndown',      path: '/',              anchor: '#sec-investments',      icon: TrendingUp,   category: 'Burndown',     size: 'standard' },
  { id: 'onetimes',          label: 'One-Time Expenses',      page: 'Burndown',      path: '/',              anchor: '#sec-onetimes',         icon: ShoppingCart,  category: 'Burndown',     size: 'standard' },
  { id: 'onetimePurchases',  label: 'One-Time Purchases',     page: 'Burndown',      path: '/',              anchor: '#sec-onetimepurchases', icon: ShoppingCart,  category: 'Burndown',     size: 'standard' },
  { id: 'onetimeIncome',     label: 'One-Time Income',        page: 'Burndown',      path: '/',              anchor: '#sec-onetimeincome',    icon: DollarSign,   category: 'Burndown',     size: 'standard' },
  { id: 'monthlyIncome',     label: 'Monthly Income',         page: 'Burndown',      path: '/',              anchor: '#sec-monthlyincome',    icon: Wallet,       category: 'Burndown',     size: 'standard' },
  { id: 'advertisingRevenue',label: 'Advertising Revenue',    page: 'Burndown',      path: '/',              anchor: '#sec-advertisingrevenue',icon: DollarSign,  category: 'Burndown',     size: 'standard' },
  { id: 'assets',            label: 'Assets',                 page: 'Burndown',      path: '/',              anchor: '#sec-assets',           icon: Building,     category: 'Burndown',     size: 'standard' },
  { id: 'properties',        label: 'Properties',             page: 'Burndown',      path: '/',              anchor: '#sec-properties',       icon: Building,     category: 'Burndown',     size: 'standard' },
  { id: 'homeImprovements',  label: 'Home Improvements',      page: 'Burndown',      path: '/',              anchor: '#sec-homeimprovements', icon: Wrench,       category: 'Burndown',     size: 'standard' },
  { id: 'whatif',            label: 'What-If Scenarios',      page: 'Burndown',      path: '/',              anchor: '#sec-whatif',           icon: Zap,          category: 'Burndown',     size: 'full' },
  { id: 'plaid',             label: 'Connected Accounts',     page: 'Burndown',      path: '/',              anchor: '#sec-plaid',            icon: Landmark,     category: 'Burndown',     size: 'full' },

  // Other pages (render compact summaries)
  { id: 'transactions',      label: 'Transactions',           page: 'Transactions',  path: '/credit-cards',  anchor: '',                      icon: CreditCard,   category: 'Transactions', size: 'standard' },
  { id: 'jobScenarios',      label: 'Job Scenarios',          page: 'Job Scenarios', path: '/job-scenarios', anchor: '',                      icon: Briefcase,    category: 'Jobs',         size: 'standard' },
  { id: 'retirement',        label: 'Retirement',             page: 'Retirement',    path: '/retirement',    anchor: '',                      icon: PiggyBank,    category: 'Retirement',   size: 'standard' },
  { id: 'goals',             label: 'Goals',                  page: 'Goals',         path: '/goals',         anchor: '',                      icon: Target,       category: 'Goals',        size: 'standard' },
  { id: 'analysis',          label: 'Analysis',               page: 'Analysis',      path: '/analysis',      anchor: '',                      icon: BarChart3,    category: 'Analysis',     size: 'standard' },
  { id: 'budget',            label: 'Budget',                 page: 'Budget',        path: '/budget',        anchor: '',                      icon: ClipboardList, category: 'Budget',      size: 'standard' },
  { id: 'budgetStreak',      label: 'Budget Streak',          page: 'Budget',        path: '/budget',        anchor: '',                      icon: Flame,         category: 'Budget',      size: 'standard' },
]

const CATEGORIES = [...new Set(WIDGET_REGISTRY.map(w => w.category))]

export default function DashboardPage() {
  useDocumentTitle('Dashboard')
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

  return (
    <main className="max-w-6xl mx-auto px-4 py-6 main-bottom-pad space-y-5">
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

      {/* Pinned widgets — tiled grid */}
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {pinnedWidgets.map(w => {
            const Adapter = WIDGET_ADAPTERS[w.id]
            return (
              <div key={w.id} className={w.size === 'full' ? 'lg:col-span-2' : ''}>
                <DashboardWidgetCard widget={w} onUnpin={unpinWidget} onNavigate={navigate}>
                  {Adapter ? <Adapter /> : <FallbackContent widget={w} />}
                </DashboardWidgetCard>
              </div>
            )
          })}
        </div>
      )}
    </main>
  )
}

function FallbackContent({ widget }) {
  return (
    <p className="text-sm py-4 text-center" style={{ color: 'var(--text-muted)' }}>
      Widget "{widget.label}" is not available.
    </p>
  )
}
