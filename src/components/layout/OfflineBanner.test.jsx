import { render, screen } from '../../test/test-utils'
import OfflineBanner from './OfflineBanner'

describe('OfflineBanner', () => {
  it('renders nothing when online and not recently offline', () => {
    const { container } = render(<OfflineBanner isOnline={true} wasOffline={false} />)
    expect(container.firstChild).toBeNull()
  })

  it('shows offline message when not online', () => {
    render(<OfflineBanner isOnline={false} wasOffline={false} />)
    expect(screen.getByText(/you're offline/i)).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('shows reconnected message when back online', () => {
    render(<OfflineBanner isOnline={true} wasOffline={true} />)
    expect(screen.getByText(/back online/i)).toBeInTheDocument()
  })

  it('has aria-live assertive for screen readers', () => {
    render(<OfflineBanner isOnline={false} wasOffline={false} />)
    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive')
  })
})
