import { render, screen } from '../../test/test-utils'
import BudgetStreakBanner from './BudgetStreakBanner'

describe('BudgetStreakBanner', () => {
  const defaultProps = {
    currentStreak: 0,
    bestStreak: 0,
    milestones: [],
    newMilestones: [],
    onAcknowledgeMilestones: vi.fn(),
  }

  it('renders current streak count', () => {
    render(<BudgetStreakBanner {...defaultProps} currentStreak={5} />)
    expect(screen.getByText('5')).toBeInTheDocument()
    expect(screen.getByText('months on budget')).toBeInTheDocument()
  })

  it('uses singular "month" for streak of 1', () => {
    render(<BudgetStreakBanner {...defaultProps} currentStreak={1} />)
    expect(screen.getByText('month on budget')).toBeInTheDocument()
  })

  it('shows encouragement when streak is zero', () => {
    render(<BudgetStreakBanner {...defaultProps} />)
    expect(screen.getByText(/stay within budget/i)).toBeInTheDocument()
  })

  it('shows best streak when higher than current', () => {
    render(<BudgetStreakBanner {...defaultProps} currentStreak={2} bestStreak={5} />)
    expect(screen.getByText('Best: 5 months')).toBeInTheDocument()
  })

  it('does not show best streak when equal to current', () => {
    render(<BudgetStreakBanner {...defaultProps} currentStreak={3} bestStreak={3} />)
    expect(screen.queryByText(/Best:/)).not.toBeInTheDocument()
  })

  it('renders milestone badges', () => {
    render(<BudgetStreakBanner {...defaultProps} currentStreak={6} milestones={[2, 3, 6]} />)
    expect(screen.getByText('2 months')).toBeInTheDocument()
    expect(screen.getByText('3 months')).toBeInTheDocument()
    expect(screen.getByText('6 months')).toBeInTheDocument()
  })

  it('calls onAcknowledgeMilestones for new milestones', () => {
    const onAck = vi.fn()
    render(
      <BudgetStreakBanner
        {...defaultProps}
        currentStreak={3}
        milestones={[2, 3]}
        newMilestones={[3]}
        onAcknowledgeMilestones={onAck}
      />
    )
    expect(onAck).toHaveBeenCalledWith([3])
  })
})
