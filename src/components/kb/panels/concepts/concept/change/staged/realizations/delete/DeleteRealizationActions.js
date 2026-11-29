import { use } from 'react'

import {
  createStagedActions,
  createStageDiscardHandlers,
} from '@/components/modal/concept/conceptModalUtils'

import ConceptStagedContext from '@/contexts/panels/concepts/ConceptStagedContext'
import ConceptModalContext from '@/contexts/panels/concepts/modal/ConceptModalContext'
import ConceptModalDataContext from '@/contexts/panels/concepts/modal/ConceptModalDataContext'

import { CONCEPT_STATE } from '@/lib/constants/conceptState.js'
import CONFIG from '@/lib/config'

const DeleteRealizationActions = () => {
  const {
    stagedState: { realizations },
    modifyConcept,
  } = use(ConceptStagedContext)
  const { closeModal } = use(ConceptModalContext)
  const { modalData } = use(ConceptModalDataContext)

  const realizationStateId = modalData?.realizationStateId
  const realization = realizations?.find(item => item.stateId === realizationStateId)

  const stageAction = {
    type: CONCEPT_STATE.REALIZATION.DELETE,
    update: {
      realizationStateId,
      realizationItem: {
        ...realization,
        action: CONCEPT_STATE.REALIZATION.DELETE,
      },
    },
  }

  const { handleDiscard, handleStage } = createStageDiscardHandlers({
    modifyConcept,
    closeModal,
    stageAction,
  })

  return createStagedActions({
    dismissLabel: CONFIG.BUTTON.CANCEL,
    name: 'DeleteRealizationActions',
    onDiscard: handleDiscard,
    onStage: handleStage,
  })
}

export default DeleteRealizationActions
