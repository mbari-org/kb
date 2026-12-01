import { use, useCallback, useRef } from 'react'

import ConceptStagedContext from '@/contexts/panels/concepts/ConceptStagedContext'
import ConceptModalContext from '@/contexts/panels/concepts/modal/ConceptModalContext'
import ConceptModalDataContext from '@/contexts/panels/concepts/modal/ConceptModalDataContext'
import useDebounce from '@/lib/hooks/useDebounce'
import useConceptNameValidate from '@/components/kb/panels/concepts/concept/change/staged/useConceptNameValidate'

import { hasTrueValue } from '@/lib/utils'

const useEditAliasHandlers = (formAlias, setFormAlias, stagedAlias) => {
  const { modifyConcept } = use(ConceptStagedContext)
  const { closeModal, setModalData } = use(ConceptModalContext)
  const { modalData } = use(ConceptModalDataContext)

  const { isValidName } = useConceptNameValidate(formAlias, modalData.modified)

  // Current modified flags; modalData.modified lags behind by the debounce
  const modifiedRef = useRef(modalData.modified)

  const debouncedUpdateModalData = useDebounce(
    useCallback(
      (updatedAlias, modified) => {
        setModalData(prev => ({ ...prev, aliasItem: updatedAlias, modified }))
      },
      [setModalData]
    )
  )

  const handleStage = useCallback(
    event => {
      event.preventDefault()

      if (modifiedRef.current.name && !isValidName) return

      const { action, aliasIndex } = modalData

      modifyConcept({
        type: action,
        update: {
          aliasIndex,
          aliasItem: formAlias,
        },
      })

      closeModal(true)
    },
    [closeModal, formAlias, isValidName, modalData, modifyConcept]
  )

  const handleChange = useCallback(
    field => event => {
      const value = event.target.value
      const updatedAlias = {
        ...formAlias,
        [field]: value,
      }

      setFormAlias(updatedAlias)

      const fieldIsModified = updatedAlias[field] !== stagedAlias[field]
      const updatedModified = { ...modifiedRef.current, [field]: fieldIsModified }
      modifiedRef.current = updatedModified

      const _modified = hasTrueValue(updatedModified)

      debouncedUpdateModalData(updatedAlias, updatedModified)
    },
    [stagedAlias, formAlias, setFormAlias, debouncedUpdateModalData]
  )

  return {
    handleStage,
    handleChange,
  }
}

export default useEditAliasHandlers
