import { useState, useEffect, useCallback, useRef } from 'react'
import { API_BASE, authHeaders, safeJson } from '../utils/apiClient'

/** Max concurrent statement fetches to avoid API Gateway throttling */
const MAX_CONCURRENCY = 6

/**
 * Fetches parsed credit card statement data via the backend API.
 * No longer accesses S3 directly.
 */
export function useStatementStorage() {
  const [index, setIndex]           = useState(null)
  const [statements, setStatements] = useState({})
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState(null)
  const inflightRef = useRef(new Map())
  const queueRef = useRef([])
  const activeRef = useRef(0)

  // Process the next item in the fetch queue (concurrency-limited)
  const processQueue = useCallback(() => {
    while (activeRef.current < MAX_CONCURRENCY && queueRef.current.length > 0) {
      const { statementId, resolve: res } = queueRef.current.shift()
      activeRef.current++
      ;(async () => {
        try {
          const response = await fetch(`${API_BASE}/api/statements/${statementId}`, {
            headers: { ...authHeaders() },
          })
          if (!response.ok) throw new Error(`Failed to load statement ${statementId}`)
          const data = await safeJson(response)
          setStatements(prev => ({ ...prev, [statementId]: data }))
          res(data)
        } catch (e) {
          setError(e.message)
          res(null)
        } finally {
          inflightRef.current.delete(statementId)
          activeRef.current--
          processQueue()
        }
      })()
    }
  }, [])

  // Load index on mount
  useEffect(() => {
    const ac = new AbortController()
    async function loadIndex() {
      try {
        const res = await fetch(`${API_BASE}/api/statements`, {
          headers: { ...authHeaders() },
          signal: ac.signal,
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await safeJson(res)
        setIndex(data)
        setLoading(false)
      } catch (e) {
        if (e.name === 'AbortError') return
        setError(e.message)
        setIndex({ version: 1, lastUpdated: null, statements: [] })
        setLoading(false)
      }
    }
    loadIndex()
    return () => ac.abort()
  }, [])

  // Lazy-load a full statement by ID (deduplicates + concurrency-limited)
  const loadStatement = useCallback((statementId) => {
    if (inflightRef.current.has(statementId)) return inflightRef.current.get(statementId)
    const promise = new Promise((resolve) => {
      queueRef.current.push({ statementId, resolve })
      processQueue()
    })
    inflightRef.current.set(statementId, promise)
    return promise
  }, [processQueue])

  // Re-fetch the index (after a new statement is parsed)
  const refreshIndex = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/statements`, {
        headers: { ...authHeaders() },
      })
      if (res.ok) {
        const data = await safeJson(res)
        setIndex(data)
      }
    } catch { /* silent */ }
  }, [])

  // Patch a single transaction in a statement (marks it as user-modified on the backend)
  const patchTransaction = useCallback(async (statementId, transactionId, updates) => {
    try {
      const res = await fetch(`${API_BASE}/api/statements/${statementId}/transactions/${transactionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(updates),
      })
      if (!res.ok) return null
      const data = await safeJson(res)
      // Update local cache with the patched transaction
      if (data.transaction) {
        setStatements(prev => {
          const stmt = prev[statementId]
          if (!stmt) return prev
          return {
            ...prev,
            [statementId]: {
              ...stmt,
              transactions: (stmt.transactions || []).map(t =>
                t.id === transactionId ? { ...t, ...data.transaction } : t
              ),
            },
          }
        })
      }
      return data
    } catch { return null }
  }, [])

  return { index, statements, loading, error, loadStatement, refreshIndex, patchTransaction }
}
