import { memo } from 'react'
import { useFinancialData } from '../../context/FinancialDataContext'
import { formatCurrency } from '../../utils/formatters'
import { HAS_API } from '../../utils/env.js'
import { useBudget } from '../../hooks/useBudget'
import { useBudgetStreak } from '../../hooks/useBudgetStreak'
import { Flame } from 'lucide-react'

// Panel component imports
import RunwayBanner from './RunwayBanner'
import ChartTabsSection from '../chart/ChartTabsSection'
import SavingsPanel from '../finances/SavingsPanel'
import UnemploymentPanel from '../finances/UnemploymentPanel'
import ExpensePanel from '../finances/ExpensePanel'
import OneTimeExpensePanel from '../finances/OneTimeExpensePanel'
import OneTimePurchasePanel from '../finances/OneTimePurchasePanel'
import OneTimeIncomePanel from '../finances/OneTimeIncomePanel'
import MonthlyIncomePanel from '../finances/MonthlyIncomePanel'
import AdvertisingRevenuePanel from '../finances/AdvertisingRevenuePanel'
import PropertyPanel from '../finances/PropertyPanel'
import HomeImprovementPanel from '../finances/HomeImprovementPanel'
import AssetsPanel from '../finances/AssetsPanel'
import InvestmentsPanel from '../finances/InvestmentsPanel'
import SubscriptionsPanel from '../finances/SubscriptionsPanel'
import CreditCardsPanel from '../finances/CreditCardsPanel'
import HealthInsurancePanel from '../finances/HealthInsurancePanel'
import SeverancePanel from '../finances/SeverancePanel'
import WhatIfPanel from '../scenarios/WhatIfPanel'
import ConnectedAccountsPanel from '../plaid/ConnectedAccountsPanel'

// ---------------------------------------------------------------------------
// Section-level adapters — render the actual interactive panel
// ---------------------------------------------------------------------------

const RunwayAdapter = memo(function RunwayAdapter() {
  const fd = useFinancialData()
  return (
    <RunwayBanner
      runoutDate={fd.current.runoutDate}
      totalRunwayMonths={fd.current.totalRunwayMonths}
      currentNetBurn={fd.current.currentNetBurn}
      savings={fd.totalSavings}
    />
  )
})

const ChartAdapter = memo(function ChartAdapter() {
  const fd = useFinancialData()
  return (
    <ChartTabsSection
      dataPoints={fd.current.dataPoints}
      runoutDate={fd.current.runoutDate}
      baseDataPoints={fd.hasWhatIf ? fd.base.dataPoints : null}
      benefitStart={fd.current.benefitStart}
      benefitEnd={fd.current.benefitEnd}
      emergencyFloor={fd.current.emergencyFloor}
      showEssentials={true}
      showBaseline={true}
      expenses={fd.expenses}
      subscriptions={fd.subscriptions}
      creditCards={fd.creditCards}
      investments={fd.investments}
      monthlyBenefits={fd.current.monthlyBenefits}
      availableDates={fd.snapshots?.availableDates || []}
      selectedHistoricalDate={fd.historicalDate}
      historicalBurndown={fd.historicalBurndown}
      snapshotLoading={fd.snapshots?.snapshotLoading || false}
      onHistoricalDateSelect={fd.handleHistoricalDateSelect}
    />
  )
})

const SavingsAdapter = memo(function SavingsAdapter() {
  const fd = useFinancialData()
  return (
    <SavingsPanel
      accounts={fd.savingsAccounts}
      onChange={fd.onSavingsChange}
      people={fd.people}
      plaidLinkedItems={fd.plaid?.linkedItems || []}
    />
  )
})

const UnemploymentAdapter = memo(function UnemploymentAdapter() {
  const fd = useFinancialData()
  return (
    <UnemploymentPanel
      value={fd.unemployment}
      onChange={fd.onUnemploymentChange}
      furloughDate={fd.furloughDate}
      onFurloughDateChange={fd.onFurloughChange}
      people={fd.people}
      derivedStartDate={fd.derivedStartDate}
    />
  )
})

const ExpenseAdapter = memo(function ExpenseAdapter() {
  const fd = useFinancialData()
  return <ExpensePanel expenses={fd.expenses} onChange={fd.onExpensesChange} people={fd.people} />
})

const HealthInsuranceAdapter = memo(function HealthInsuranceAdapter() {
  const fd = useFinancialData()
  return (
    <HealthInsurancePanel
      items={fd.healthInsurance}
      onChange={fd.onHealthInsuranceChange}
      people={fd.people}
      expenses={fd.expenses}
    />
  )
})

const SeveranceAdapter = memo(function SeveranceAdapter() {
  const fd = useFinancialData()
  return (
    <SeverancePanel
      value={fd.severance}
      onChange={fd.onSeveranceChange}
      baseRunwayMonths={fd.base?.totalRunwayMonths}
      withRunwayMonths={fd.current.totalRunwayMonths}
    />
  )
})

const SubscriptionsAdapter = memo(function SubscriptionsAdapter() {
  const fd = useFinancialData()
  return <SubscriptionsPanel subscriptions={fd.subscriptions} onChange={fd.onSubsChange} people={fd.people} />
})

const CreditCardsAdapter = memo(function CreditCardsAdapter() {
  const fd = useFinancialData()
  return <CreditCardsPanel cards={fd.creditCards} onChange={fd.onCreditCardsChange} people={fd.people} />
})

const InvestmentsAdapter = memo(function InvestmentsAdapter() {
  const fd = useFinancialData()
  return <InvestmentsPanel investments={fd.investments} onChange={fd.onInvestmentsChange} people={fd.people} />
})

const OneTimeExpenseAdapter = memo(function OneTimeExpenseAdapter() {
  const fd = useFinancialData()
  return (
    <OneTimeExpensePanel
      expenses={fd.oneTimeExpenses}
      onChange={fd.onOneTimeExpChange}
      people={fd.people}
      allTransactions={fd.effectiveTransactions}
      transactionLinks={fd.transactionLinks}
    />
  )
})

const OneTimePurchaseAdapter = memo(function OneTimePurchaseAdapter() {
  const fd = useFinancialData()
  return (
    <OneTimePurchasePanel
      purchases={fd.oneTimePurchases}
      onChange={fd.onOneTimePurchChange}
      people={fd.people}
      allTransactions={fd.effectiveTransactions}
      transactionLinks={fd.transactionLinks}
    />
  )
})

const OneTimeIncomeAdapter = memo(function OneTimeIncomeAdapter() {
  const fd = useFinancialData()
  return (
    <OneTimeIncomePanel
      items={fd.oneTimeIncome}
      onChange={fd.onOneTimeIncChange}
      people={fd.people}
      allTransactions={fd.effectiveTransactions}
      transactionLinks={fd.transactionLinks}
    />
  )
})

const MonthlyIncomeAdapter = memo(function MonthlyIncomeAdapter() {
  const fd = useFinancialData()
  return <MonthlyIncomePanel items={fd.monthlyIncome} onChange={fd.onMonthlyIncChange} people={fd.people} />
})

const AdvertisingRevenueAdapter = memo(function AdvertisingRevenueAdapter() {
  const fd = useFinancialData()
  return <AdvertisingRevenuePanel value={fd.advertisingRevenue} onChange={fd.onAdvertisingRevenueChange} people={fd.people} />
})

const AssetsAdapter = memo(function AssetsAdapter() {
  const fd = useFinancialData()
  return <AssetsPanel assets={fd.assets} onChange={fd.onAssetsChange} people={fd.people} />
})

const PropertyAdapter = memo(function PropertyAdapter() {
  const fd = useFinancialData()
  return <PropertyPanel properties={fd.properties} onChange={fd.onPropertiesChange} />
})

const HomeImprovementAdapter = memo(function HomeImprovementAdapter() {
  const fd = useFinancialData()
  return (
    <HomeImprovementPanel
      improvements={fd.homeImprovements}
      onChange={fd.onHomeImprovementsChange}
      properties={fd.properties}
      people={fd.people}
    />
  )
})

const WhatIfAdapter = memo(function WhatIfAdapter() {
  const fd = useFinancialData()
  return (
    <WhatIfPanel
      value={fd.whatIf}
      onChange={fd.onWhatIfChange}
      onReset={fd.onWhatIfReset}
      baseRunwayMonths={fd.base?.totalRunwayMonths}
      altRunwayMonths={fd.current.totalRunwayMonths}
      assetProceeds={fd.assetProceeds}
      unemployment={fd.unemployment}
      expenses={fd.expenses}
      subscriptions={fd.subscriptions}
      creditCards={fd.creditCards}
      templates={fd.templates}
      currentResult={fd.current}
      templateResults={fd.templateResults}
      jobScenarios={fd.jobScenarios}
      onJobScenariosChange={fd.onJobScenariosChange}
      jobScenarioResults={fd.jobScenarioResults}
    />
  )
})

const PlaidAdapter = memo(function PlaidAdapter() {
  const fd = useFinancialData()
  const plaid = fd.tierGatedPlaid
  if (!HAS_API || !plaid) return <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Bank sync not available.</p>
  return (
    <ConnectedAccountsPanel
      linkedItems={plaid.linkedItems}
      syncing={plaid.syncing}
      lastSync={plaid.lastSync}
      error={plaid.error}
      loading={plaid.loading}
      fetchAccounts={plaid.fetchAccounts}
      syncAll={plaid.syncAll}
      disconnect={plaid.disconnect}
      hasFetched={plaid.hasFetched}
      createUpdateLinkToken={plaid.createUpdateLinkToken}
    />
  )
})

// ---------------------------------------------------------------------------
// Page-level adapters — compact metric summaries
// ---------------------------------------------------------------------------

function MetricRow({ label, value }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{label}</span>
      <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{value}</span>
    </div>
  )
}

const TransactionsSummary = memo(function TransactionsSummary() {
  const fd = useFinancialData()
  const txns = fd.effectiveTransactions || []
  const totalSpend = txns.reduce((sum, t) => sum + (t.amount > 0 ? t.amount : 0), 0)
  return (
    <div className="space-y-1">
      <MetricRow label="Total transactions" value={txns.length.toLocaleString()} />
      <MetricRow label="Total spend" value={formatCurrency(totalSpend)} />
    </div>
  )
})

const JobScenariosSummary = memo(function JobScenariosSummary() {
  const fd = useFinancialData()
  const scenarios = fd.jobScenarios || []
  const salaries = scenarios.map(s => s.grossAnnualSalary || (s.monthlyTakeHome || 0) * 12).filter(Boolean)
  const min = salaries.length ? Math.min(...salaries) : 0
  const max = salaries.length ? Math.max(...salaries) : 0
  return (
    <div className="space-y-1">
      <MetricRow label="Scenarios" value={scenarios.length} />
      {salaries.length > 0 && (
        <MetricRow label="Salary range" value={`${formatCurrency(min)} – ${formatCurrency(max)}`} />
      )}
    </div>
  )
})

const RetirementSummary = memo(function RetirementSummary() {
  const fd = useFinancialData()
  const r = fd.retirement || {}
  return (
    <div className="space-y-1">
      <MetricRow label="Target age" value={r.targetAge || '—'} />
      <MetricRow label="Current savings" value={formatCurrency(r.currentSavings || 0)} />
      <MetricRow label="Monthly contribution" value={formatCurrency(r.monthlyContribution || 0)} />
    </div>
  )
})

const GoalsSummary = memo(function GoalsSummary() {
  const fd = useFinancialData()
  const goals = fd.goals || []
  const completed = goals.filter(g => g.completed).length
  return (
    <div className="space-y-1">
      <MetricRow label="Total goals" value={goals.length} />
      <MetricRow label="Completed" value={completed} />
      {goals.length > 0 && (
        <MetricRow label="Progress" value={`${Math.round((completed / goals.length) * 100)}%`} />
      )}
    </div>
  )
})

const AnalysisSummary = memo(function AnalysisSummary() {
  const fd = useFinancialData()
  return (
    <div className="space-y-1">
      <MetricRow label="Runway" value={`${fd.current.totalRunwayMonths?.toFixed(1) || '—'} months`} />
      <MetricRow label="Net burn" value={formatCurrency(fd.current.currentNetBurn || 0)} />
      <MetricRow label="Monthly benefits" value={formatCurrency(fd.current.monthlyBenefits || 0)} />
    </div>
  )
})

const BudgetSummary = memo(function BudgetSummary() {
  const fd = useFinancialData()
  const budgets = fd.categoryBudgets || {}
  const count = Object.keys(budgets).length
  return (
    <div className="space-y-1">
      <MetricRow label="Budget categories" value={count} />
      <MetricRow label="Monthly expenses" value={formatCurrency(fd.current.effectiveExpenses || 0)} />
    </div>
  )
})

const BudgetStreakWidget = memo(function BudgetStreakWidget() {
  const fd = useFinancialData()
  const { trendData } = useBudget(fd.categoryBudgets, fd.effectiveTransactions, fd.transactionOverrides)
  const { currentStreak, bestStreak } = useBudgetStreak(trendData, fd.budgetStreak?.acknowledgedMilestones || [])
  const isActive = currentStreak > 0
  const color = isActive ? 'var(--accent-emerald)' : 'var(--text-muted)'

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <Flame size={18} strokeWidth={1.75} style={{ color }} />
        <span className="text-lg font-bold tabular-nums" style={{ color }}>{currentStreak}</span>
        <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          {currentStreak === 1 ? 'month' : 'months'} on budget
        </span>
      </div>
      {bestStreak > currentStreak && (
        <MetricRow label="Best streak" value={`${bestStreak} months`} />
      )}
    </div>
  )
})

// ---------------------------------------------------------------------------
// Adapter map — keyed by widget registry ID
// ---------------------------------------------------------------------------

export const WIDGET_ADAPTERS = {
  runway: RunwayAdapter,
  chart: ChartAdapter,
  savings: SavingsAdapter,
  unemployment: UnemploymentAdapter,
  expenses: ExpenseAdapter,
  healthInsurance: HealthInsuranceAdapter,
  severance: SeveranceAdapter,
  subscriptions: SubscriptionsAdapter,
  creditCards: CreditCardsAdapter,
  investments: InvestmentsAdapter,
  onetimes: OneTimeExpenseAdapter,
  onetimePurchases: OneTimePurchaseAdapter,
  onetimeIncome: OneTimeIncomeAdapter,
  monthlyIncome: MonthlyIncomeAdapter,
  advertisingRevenue: AdvertisingRevenueAdapter,
  assets: AssetsAdapter,
  properties: PropertyAdapter,
  homeImprovements: HomeImprovementAdapter,
  whatif: WhatIfAdapter,
  plaid: PlaidAdapter,
  // Page-level summaries
  transactions: TransactionsSummary,
  jobScenarios: JobScenariosSummary,
  retirement: RetirementSummary,
  goals: GoalsSummary,
  analysis: AnalysisSummary,
  budget: BudgetSummary,
  budgetStreak: BudgetStreakWidget,
}
