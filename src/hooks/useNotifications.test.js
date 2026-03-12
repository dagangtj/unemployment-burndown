import { renderHook, act } from '@testing-library/react'
import { useNotifications } from './useNotifications'

const basePreferences = {
  enabled: true,
  mutedUntil: null,
  thresholds: {
    runwayCritical: 3,
    runwayWarning: 6,
    runwaySafe: 12,
    benefitEndDays: 30,
    balanceMilestones: [0.5, 0.25, 0.10],
    emergencyFundMonthsWarning: 3,
    emergencyFundMonthsCritical: 1,
  },
  dismissedIds: [],
}

const baseBurndown = {
  totalRunwayMonths: 8,
  runoutDate: '2027-01-01',
  benefitEnd: null,
  dataPoints: [{ balance: 10000, rawBalance: 10000 }],
}

describe('useNotifications - emergency fund alerts', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('emits critical alert when EF covers less than 1 month', () => {
    const efInfo = { total: 500, monthsCovered: 0.5, monthlyEssentialExpenses: 1000 }
    const { result } = renderHook(() =>
      useNotifications(baseBurndown, basePreferences, 10000, { emergencyFundInfo: efInfo })
    )
    act(() => vi.advanceTimersByTime(5000))
    const efAlert = result.current.notifications.find(n => n.type === 'emergency_fund_critical')
    expect(efAlert).toBeTruthy()
    expect(efAlert.severity).toBe('critical')
  })

  it('emits warning alert when EF covers less than 3 months', () => {
    const efInfo = { total: 2000, monthsCovered: 2.0, monthlyEssentialExpenses: 1000 }
    const { result } = renderHook(() =>
      useNotifications(baseBurndown, basePreferences, 10000, { emergencyFundInfo: efInfo })
    )
    act(() => vi.advanceTimersByTime(5000))
    const efAlert = result.current.notifications.find(n => n.type === 'emergency_fund_warning')
    expect(efAlert).toBeTruthy()
    expect(efAlert.severity).toBe('warning')
  })

  it('emits no EF alert when fund covers 3+ months', () => {
    const efInfo = { total: 5000, monthsCovered: 5.0, monthlyEssentialExpenses: 1000 }
    const { result } = renderHook(() =>
      useNotifications(baseBurndown, basePreferences, 10000, { emergencyFundInfo: efInfo })
    )
    act(() => vi.advanceTimersByTime(5000))
    const efAlerts = result.current.notifications.filter(n =>
      n.type === 'emergency_fund_critical' || n.type === 'emergency_fund_warning'
    )
    expect(efAlerts).toHaveLength(0)
  })

  it('emits no EF alert when no emergency fund info is provided', () => {
    const { result } = renderHook(() =>
      useNotifications(baseBurndown, basePreferences, 10000, {})
    )
    act(() => vi.advanceTimersByTime(5000))
    const efAlerts = result.current.notifications.filter(n =>
      n.type?.startsWith('emergency_fund')
    )
    expect(efAlerts).toHaveLength(0)
  })

  it('emits no EF alert when EF total is 0', () => {
    const efInfo = { total: 0, monthsCovered: null, monthlyEssentialExpenses: 1000 }
    const { result } = renderHook(() =>
      useNotifications(baseBurndown, basePreferences, 10000, { emergencyFundInfo: efInfo })
    )
    act(() => vi.advanceTimersByTime(5000))
    const efAlerts = result.current.notifications.filter(n =>
      n.type?.startsWith('emergency_fund')
    )
    expect(efAlerts).toHaveLength(0)
  })
})
