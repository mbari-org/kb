import { StrictMode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import useConceptStalenessProbe from '@/contexts/panels/concepts/useConceptStalenessProbe'

import { getConceptById } from '@/lib/api/concept'

const StrictWrapper = ({ children }) => <StrictMode>{children}</StrictMode>

describe('useConceptStalenessProbe', () => {
  it('reports a concept stale under StrictMode when the server copy has a newer lastUpdated', async () => {
    const cached = { id: 89, name: 'dingo', lastUpdated: '2026-11-28T09:00:00Z' }
    const apiPayload = vi.fn(async () => ({ lastUpdated: '2026-11-28T10:00:00Z' }))
    const onStale = vi.fn()

    const { result } = renderHook(() => useConceptStalenessProbe({ apiFns: { apiPayload }, onStale }), {
      wrapper: StrictWrapper,
    })

    act(() => {
      result.current(cached)
    })

    await waitFor(() => {
      expect(onStale).toHaveBeenCalledWith(cached)
    })
    expect(apiPayload).toHaveBeenCalledWith(getConceptById, 89)
  })

  it('does not report stale when the server lastUpdated matches the cached one', async () => {
    const cached = { id: 89, name: 'dingo', lastUpdated: '2026-11-28T09:00:00Z' }
    const apiPayload = vi.fn(async () => ({ lastUpdated: '2026-11-28T09:00:00Z' }))
    const onStale = vi.fn()

    const { result } = renderHook(() => useConceptStalenessProbe({ apiFns: { apiPayload }, onStale }), {
      wrapper: StrictWrapper,
    })

    act(() => {
      result.current(cached)
    })

    await waitFor(() => {
      expect(apiPayload).toHaveBeenCalledWith(getConceptById, 89)
    })
    expect(onStale).not.toHaveBeenCalled()
  })
})
