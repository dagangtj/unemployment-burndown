import { renderHook } from '@testing-library/react'
import { useBudgetStreak, STREAK_MILESTONES } from './useBudgetStreak'
import dayjs from 'dayjs'

// Helper to build trendData entries
function entry(month, adherencePct) {
  return { month, label: month, totalBudget: 1000, totalActual: adherencePct * 10, adherencePct }
}

describe('useBudgetStreak', () => {
  it('returns zeros for empty trendData', () => {
    const { result } = renderHook(() => useBudgetStreak([], []))
    expect(result.current).toEqual({
      currentStreak: 0,
      bestStreak: 0,
      milestones: [],
      newMilestones: [],
    })
  })

  it('returns zeros for null trendData', () => {
    const { result } = renderHook(() => useBudgetStreak(null, []))
    expect(result.current.currentStreak).toBe(0)
  })

  it('counts consecutive on-budget months from most recent backward', () => {
    const data = [
      entry('2025-09', 110), // over budget — breaks streak
      entry('2025-10', 95),
      entry('2025-11', 80),
      entry('2025-12', 100), // exactly 100 counts as on budget
    ]
    const { result } = renderHook(() => useBudgetStreak(data, []))
    expect(result.current.currentStreak).toBe(3)
  })

  it('excludes the current in-progress month', () => {
    const currentMonth = dayjs().format('YYYY-MM')
    const prevMonth = dayjs().subtract(1, 'month').format('YYYY-MM')
    const data = [
      entry(prevMonth, 90),
      entry(currentMonth, 50), // should be excluded
    ]
    const { result } = renderHook(() => useBudgetStreak(data, []))
    expect(result.current.currentStreak).toBe(1)
  })

  it('computes bestStreak as the longest historical run', () => {
    const data = [
      entry('2025-06', 80),
      entry('2025-07', 90),
      entry('2025-08', 95),
      entry('2025-09', 85),  // 4-month streak
      entry('2025-10', 110), // break
      entry('2025-11', 90),
      entry('2025-12', 95),  // 2-month streak (current)
    ]
    const { result } = renderHook(() => useBudgetStreak(data, []))
    expect(result.current.currentStreak).toBe(2)
    expect(result.current.bestStreak).toBe(4)
  })

  it('detects reached milestones', () => {
    // 3-month streak should reach milestones 2 and 3
    const data = [
      entry('2025-10', 90),
      entry('2025-11', 85),
      entry('2025-12', 95),
    ]
    const { result } = renderHook(() => useBudgetStreak(data, []))
    expect(result.current.milestones).toEqual([2, 3])
  })

  it('filters out already-acknowledged milestones from newMilestones', () => {
    const data = [
      entry('2025-10', 90),
      entry('2025-11', 85),
      entry('2025-12', 95),
    ]
    const { result } = renderHook(() => useBudgetStreak(data, [2]))
    expect(result.current.milestones).toEqual([2, 3])
    expect(result.current.newMilestones).toEqual([3])
  })

  it('returns empty milestones when streak is below threshold', () => {
    const data = [entry('2025-12', 90)]
    const { result } = renderHook(() => useBudgetStreak(data, []))
    expect(result.current.currentStreak).toBe(1)
    expect(result.current.milestones).toEqual([])
    expect(result.current.newMilestones).toEqual([])
  })

  it('handles all months over budget', () => {
    const data = [
      entry('2025-10', 110),
      entry('2025-11', 120),
      entry('2025-12', 105),
    ]
    const { result } = renderHook(() => useBudgetStreak(data, []))
    expect(result.current.currentStreak).toBe(0)
    expect(result.current.bestStreak).toBe(0)
  })

  it('treats adherencePct of exactly 100 as on budget', () => {
    const data = [
      entry('2025-11', 100),
      entry('2025-12', 100),
    ]
    const { result } = renderHook(() => useBudgetStreak(data, []))
    expect(result.current.currentStreak).toBe(2)
  })
})
