import { apiFetch } from './apiClient'

describe('apiFetch offline guard', () => {
  const originalOnLine = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine')

  afterEach(() => {
    if (originalOnLine) {
      Object.defineProperty(Navigator.prototype, 'onLine', originalOnLine)
    }
  })

  it('throws immediately when offline', async () => {
    Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false, configurable: true })
    await expect(apiFetch('/api/test')).rejects.toThrow(/you are offline/i)
  })
})
