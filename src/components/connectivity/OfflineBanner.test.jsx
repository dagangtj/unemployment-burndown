import { render, screen } from '../../test/test-utils'
import OfflineBanner from './OfflineBanner'

describe('OfflineBanner', () => {
  it('renders nothing when online and was never offline', () => {
    const { container } = render(<OfflineBanner online={true} wasOffline={false} />)
    expect(container.firstChild).toBeNull()
  })

  it('shows offline message when not online', () => {
    render(<OfflineBanner online={false} wasOffline={false} />)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByText(/you're offline/i)).toBeInTheDocument()
  })

  it('shows reconnected message when back online after being offline', () => {
    render(<OfflineBanner online={true} wasOffline={true} />)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByText(/back online/i)).toBeInTheDocument()
  })

  it('has aria-live="assertive" for screen reader announcement', () => {
    render(<OfflineBanner online={false} wasOffline={false} />)
    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive')
  })
})
