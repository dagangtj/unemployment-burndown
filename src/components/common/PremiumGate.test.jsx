import { render, screen } from '../../test/test-utils'
import { TierProvider } from '../../context/TierContext'
import PremiumGate from './PremiumGate'

function renderWithTier(ui, { tier } = {}) {
  const user = tier ? { tier } : null
  return render(
    <TierProvider user={user}>
      {ui}
    </TierProvider>
  )
}

describe('PremiumGate', () => {
  it('shows children for premium users', () => {
    renderWithTier(
      <PremiumGate><span>Premium content</span></PremiumGate>,
      { tier: 'premium' }
    )
    expect(screen.getByText('Premium content')).toBeInTheDocument()
  })

  it('shows children for free users (all users have full access)', () => {
    renderWithTier(
      <PremiumGate><span>Premium content</span></PremiumGate>,
      { tier: 'free' }
    )
    expect(screen.getByText('Premium content')).toBeInTheDocument()
  })

  it('shows children regardless of tier (gating disabled)', () => {
    renderWithTier(
      <PremiumGate fallback={<span>Custom fallback</span>}>
        <span>Premium content</span>
      </PremiumGate>,
      { tier: 'free' }
    )
    expect(screen.getByText('Premium content')).toBeInTheDocument()
    expect(screen.queryByText('Custom fallback')).not.toBeInTheDocument()
  })
})
