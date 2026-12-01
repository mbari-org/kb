import { use, useCallback } from 'react'

import ConceptModalContext from '@/contexts/panels/concepts/modal/ConceptModalContext'
import useCommitStaged from '@/contexts/panels/concepts/staged/save/useCommitStaged'

import enqueueConceptMutation from '@/lib/concept/enqueueConceptMutation'

import CONFIG from '@/lib/config'

const { PROCESSING } = CONFIG

const useSaveStaged = () => {
  const { closeModal, withProcessing } = use(ConceptModalContext)
  const commitStaged = useCommitStaged()

  return useCallback(() => {
    return withProcessing(
      () =>
        enqueueConceptMutation(async () => {
          await commitStaged()
          closeModal()
        }),
      PROCESSING.SAVE,
      PROCESSING.ARG.CONCEPT
    )
  }, [closeModal, commitStaged, withProcessing])
}

export default useSaveStaged
