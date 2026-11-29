import { useCallback, useEffect, useRef } from 'react'

import { isNotFoundError } from '@/lib/errors'

const toLoadConceptError = (error, conceptName) => ({
  conceptName,
  message: error?.message || 'Failed to load concept',
  original: error?.original || error,
})

// Custom hook to handle async concept loading with race condition protection
const useConceptLoader = ({
  getConcept,
  getSelected,
  handleLoadConceptError,
  handleMissingConcept,
  handleSetConcept,
  isConceptLoaded,
  loadConcept,
  reloadTaxonomy,
  setEditing,
}) => {
  const isLoadingConcept = useRef(false)
  const isMountedRef = useRef(true)

  useEffect(() => {
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const loadOrRecover = useCallback(
    async conceptName => {
      try {
        return { concept: await loadConcept(conceptName) }
      } catch (error) {
        if (!isNotFoundError(error)) throw error
      }

      const parentName = getConcept(conceptName)?.parent
      await reloadTaxonomy()

      try {
        return { concept: await loadConcept(conceptName) }
      } catch (error) {
        if (!isNotFoundError(error)) throw error
        if (getSelected('concept') === conceptName) handleMissingConcept(conceptName, parentName)
        return { missing: true }
      }
    },
    [getConcept, getSelected, handleMissingConcept, loadConcept, reloadTaxonomy]
  )

  const conceptLoader = useCallback(
    async selectedConcept => {
      if (isConceptLoaded(selectedConcept)) {
        const loadedConcept = getConcept(selectedConcept)
        if (!loadedConcept) {
          handleLoadConceptError(
            toLoadConceptError(new Error(`Concept marked loaded but lookup failed: ${selectedConcept}`), selectedConcept)
          )
          return
        }

        await handleSetConcept(loadedConcept)
        return
      }

      if (isLoadingConcept.current) {
        return
      }

      try {
        isLoadingConcept.current = true
        setEditing(false)

        const conceptToLoad = selectedConcept

        const { concept: loadedConcept, missing } = await loadOrRecover(conceptToLoad)
        if (missing) return
        if (!loadedConcept) {
          throw new Error(`Failed to load concept: ${conceptToLoad}`)
        }

        if (isMountedRef.current) {
          const currentSelected = getSelected('concept')
          if (currentSelected === conceptToLoad) {
            await handleSetConcept(loadedConcept)
          }
        }
      } catch (error) {
        if (isMountedRef.current) {
          const currentSelected = getSelected('concept')
          if (currentSelected === selectedConcept) {
            handleLoadConceptError(toLoadConceptError(error, selectedConcept))
          }
        }
      } finally {
        isLoadingConcept.current = false
      }
    },
    [getConcept, getSelected, handleLoadConceptError, handleSetConcept, isConceptLoaded, loadOrRecover, setEditing]
  )

  return conceptLoader
}

export default useConceptLoader
