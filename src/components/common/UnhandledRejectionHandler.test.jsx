import { render } from '../../test/test-utils'
import UnhandledRejectionHandler from './UnhandledRejectionHandler'
import * as ToastContext from '../../context/ToastContext.jsx'

describe('UnhandledRejectionHandler', () => {
  let errorFn

  beforeEach(() => {
    errorFn = vi.fn()
    vi.spyOn(ToastContext, 'useToast').mockReturnValue({
      error: errorFn,
      success: vi.fn(),
      warning: vi.fn(),
      info: vi.fn(),
      addToast: vi.fn(),
      removeToast: vi.fn(),
      toasts: [],
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders nothing to the DOM', () => {
    const { container } = render(<UnhandledRejectionHandler />)
    expect(container.innerHTML).toBe('')
  })

  it('registers and cleans up the unhandledrejection listener', () => {
    const addSpy = vi.spyOn(window, 'addEventListener')
    const removeSpy = vi.spyOn(window, 'removeEventListener')

    const { unmount } = render(<UnhandledRejectionHandler />)

    expect(addSpy).toHaveBeenCalledWith('unhandledrejection', expect.any(Function))

    unmount()

    expect(removeSpy).toHaveBeenCalledWith('unhandledrejection', expect.any(Function))
  })

  it('shows a toast when an unhandled rejection occurs with an Error', () => {
    render(<UnhandledRejectionHandler />)

    const error = new Error('Network request failed')
    const event = new PromiseRejectionEvent('unhandledrejection', {
      reason: error,
      promise: Promise.reject(error),
    })
    event.promise.catch(() => {})

    window.dispatchEvent(event)

    expect(errorFn).toHaveBeenCalledWith('Something went wrong', 'Network request failed')
  })

  it('shows a toast with a string rejection reason', () => {
    render(<UnhandledRejectionHandler />)

    const reason = 'Token expired'
    const event = new PromiseRejectionEvent('unhandledrejection', {
      reason,
      promise: Promise.reject(reason),
    })
    event.promise.catch(() => {})

    window.dispatchEvent(event)

    expect(errorFn).toHaveBeenCalledWith('Something went wrong', 'Token expired')
  })

  it('shows a generic message for non-string, non-Error rejections', () => {
    render(<UnhandledRejectionHandler />)

    const reason = { code: 500 }
    const event = new PromiseRejectionEvent('unhandledrejection', {
      reason,
      promise: Promise.reject(reason),
    })
    event.promise.catch(() => {})

    window.dispatchEvent(event)

    expect(errorFn).toHaveBeenCalledWith('Something went wrong', 'An unexpected error occurred')
  })
})
