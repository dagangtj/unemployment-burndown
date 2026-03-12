import { render, screen } from '../../test/test-utils'
import { Routes, Route } from 'react-router-dom'
import ProtectedRoute from './ProtectedRoute'
import * as apiClient from '../../utils/apiClient'

vi.mock('../../utils/apiClient', async () => {
  const actual = await vi.importActual('../../utils/apiClient')
  return { ...actual, getToken: vi.fn() }
})

function renderWithRoutes({ user, requireAdmin, route = '/protected' } = {}) {
  return render(
    <Routes>
      <Route path="/" element={<div>home page</div>} />
      <Route path="/login" element={<div>login page</div>} />
      <Route
        path="/protected"
        element={
          <ProtectedRoute user={user} requireAdmin={requireAdmin}>
            <div>secret content</div>
          </ProtectedRoute>
        }
      />
    </Routes>,
    { route }
  )
}


describe('ProtectedRoute', () => {
  afterEach(() => vi.restoreAllMocks())

  it('renders children when token exists', () => {
    apiClient.getToken.mockReturnValue('valid-token')
    renderWithRoutes({ user: { id: '1' } })
    expect(screen.getByText('secret content')).toBeInTheDocument()
  })

  it('redirects to / when token is missing', () => {
    apiClient.getToken.mockReturnValue(null)
    renderWithRoutes({ user: null })
    expect(screen.queryByText('secret content')).not.toBeInTheDocument()
    expect(screen.getByText('login page')).toBeInTheDocument()
  })

  it('allows admin users when requireAdmin is set', () => {
    apiClient.getToken.mockReturnValue('valid-token')
    renderWithRoutes({ user: { id: '1', isSuperAdmin: true }, requireAdmin: true })
    expect(screen.getByText('secret content')).toBeInTheDocument()
  })

  it('redirects non-admin users when requireAdmin is set', () => {
    apiClient.getToken.mockReturnValue('valid-token')
    renderWithRoutes({ user: { id: '1' }, requireAdmin: true })
    expect(screen.queryByText('secret content')).not.toBeInTheDocument()
    expect(screen.getByText('home page')).toBeInTheDocument()
  })

  it('redirects when requireAdmin and user is null', () => {
    apiClient.getToken.mockReturnValue('valid-token')
    renderWithRoutes({ user: null, requireAdmin: true })
    expect(screen.queryByText('secret content')).not.toBeInTheDocument()
    expect(screen.getByText('home page')).toBeInTheDocument()

  })
})
