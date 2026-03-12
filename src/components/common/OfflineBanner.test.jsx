import { render, screen } from '../../test/test-utils'
import OfflineBanner from './OfflineBanner'

describe('OfflineBanner', () => {
  it('renders offline message', () => {
    render(<OfflineBanner />)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByText(/you're offline/i)).toBeInTheDocument()
  })
})
