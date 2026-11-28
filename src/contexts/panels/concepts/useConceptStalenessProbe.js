import { useCallback, useEffect, useRef } from 'react'

import { getConceptById } from '@/lib/api/concept'

// Re-fetches a cached concept by id in the background and reports via onStale when the server copy is newer.
//  Runs only on cache hits (a cached re-select makes no other server call, so this is the lone freshness check).
const useConceptStalenessProbe = ({ apiFns, onStale }) => {
  const isMountedRef = useRef(true)
  const inFlightRef = useRef(new Set())

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  return useCallback(
    cachedConcept => {
      if (!apiFns) return

      const { id, lastUpdated } = cachedConcept
      if (id == null || lastUpdated == null) return

      if (inFlightRef.current.has(id)) return
      inFlightRef.current.add(id)

      apiFns
        .apiPayload(getConceptById, id)
        .then(fresh => {
          inFlightRef.current.delete(id)
          if (!isMountedRef.current || !fresh) return
          if (fresh.lastUpdated && fresh.lastUpdated !== lastUpdated) {
            onStale(cachedConcept)
          }
        })
        .catch(() => {
          inFlightRef.current.delete(id)
        })
    },
    [apiFns, onStale]
  )
}

export default useConceptStalenessProbe
