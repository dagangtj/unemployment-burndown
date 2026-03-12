import { useMemo } from 'react'
import dayjs from 'dayjs'

export const STREAK_MILESTONES = [2, 3, 6, 12, 24]

/**
 * Computes budget hot-streak data from useBudget's trendData.
 *
 * A month counts as "on budget" when adherencePct <= 100
 * (total actual spending ≤ total budget). The current in-progress
 * month is excluded so only completed months affect the streak.
 *
 * @param {Array}  trendData              - from useBudget: [{ month, adherencePct, ... }]
 * @param {Array}  acknowledgedMilestones - milestone numbers the user has already seen
 * @returns {{ currentStreak, bestStreak, milestones, newMilestones }}
 */
export function useBudgetStreak(trendData, acknowledgedMilestones = []) {
  return useMemo(() => {
    if (!trendData || trendData.length === 0) {
      return { currentStreak: 0, bestStreak: 0, milestones: [], newMilestones: [] }
    }

    // Exclude the current in-progress month
    const currentMonth = dayjs().format('YYYY-MM')
    const completed = trendData.filter(d => d.month < currentMonth)

    // Current streak: consecutive on-budget months from most recent backward
    let currentStreak = 0
    for (let i = completed.length - 1; i >= 0; i--) {
      if (completed[i].adherencePct <= 100) {
        currentStreak++
      } else {
        break
      }
    }

    // Best streak: longest consecutive run in available data
    let bestStreak = 0
    let run = 0
    for (const d of completed) {
      if (d.adherencePct <= 100) {
        run++
        bestStreak = Math.max(bestStreak, run)
      } else {
        run = 0
      }
    }

    // Milestones reached and newly reached
    const milestones = STREAK_MILESTONES.filter(m => currentStreak >= m)
    const newMilestones = milestones.filter(m => !acknowledgedMilestones.includes(m))

    return { currentStreak, bestStreak, milestones, newMilestones }
  }, [trendData, acknowledgedMilestones])
}
