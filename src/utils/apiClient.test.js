import { apiFetch } from './apiClient'

describe('apiFetch', () => {
  let originalOnLine

  beforeEach(() => {
    originalOnLine = navigator.onLine
  })

  afterEach(() => {
    Object.defineProperty(navigator, 'onLine', { value: originalOnLine, configurable: true })
  })

  it('throws with offline message when navigator.onLine is false', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    await expect(apiFetch('/api/test')).rejects.toThrow('You are offline')
  })
})
