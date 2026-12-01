import { use, useCallback } from 'react'

import { normalizeConcept } from '@/lib/api/concept'

import ConceptContext from '@/contexts/panels/concepts/ConceptContext'
import ConceptStagedContext from '@/contexts/panels/concepts/ConceptStagedContext'
import SelectedContext from '@/contexts/selected/SelectedContext'
import TaxonomyContext from '@/contexts/taxonomy/TaxonomyContext'

import applyRenameSideEffects from '@/contexts/panels/concepts/staged/save/applyRenameSideEffects'
import applyUpdateResults from '@/contexts/panels/concepts/staged/save/applyUpdateResults'
import submitStaged from '@/contexts/panels/concepts/staged/save/submitStaged'
import useUpdatesContext from '@/contexts/panels/concepts/staged/save/useUpdatesContext'

import { CONCEPT } from '@/lib/constants'
import { CONCEPT_STATE } from '@/lib/constants/conceptState.js'
import { PANEL_DATA } from '@/lib/constants/panelData.js'

const useCommitStaged = () => {
  const { initialState, relabelConceptPaths, resetConceptPaths, setConcept, setEditing } = use(ConceptContext)
  const { stagedState } = use(ConceptStagedContext)
  const { updateSelected } = use(SelectedContext)
  const { conceptEditsRefresh } = use(TaxonomyContext)

  const updatesContext = useUpdatesContext()

  return useCallback(async () => {
    const { apiFns, isAdmin, refreshPanelData, reloadConceptRealizations, staleConcept } = updatesContext

    const updatesInfo = await submitStaged(initialState, stagedState, updatesContext)

    const conceptName = updatesInfo?.updatedValue(CONCEPT.FIELD.NAME)?.value || staleConcept.name

    const nameUpdated = updatesInfo.hasUpdated(CONCEPT.FIELD.NAME)

    if (nameUpdated) {
      await applyRenameSideEffects(updatesContext, updatesInfo)
    }

    if (updatesInfo.hasUpdated(CONCEPT.FIELD.PARENT)) {
      resetConceptPaths()
    } else if (nameUpdated) {
      relabelConceptPaths(staleConcept.name, conceptName)
    }

    if (updatesInfo.hasUpdated(CONCEPT.FIELD.REALIZATIONS)) {
      await reloadConceptRealizations(conceptName)
    }

    if (updatesInfo.hasUpdated(CONCEPT.FIELD.TEMPLATES)) {
      await refreshPanelData(PANEL_DATA.TEMPLATES)
    }

    const freshConcept = { ...staleConcept, name: conceptName }
    delete freshConcept.realizations
    delete freshConcept.templates
    if (freshConcept.media === undefined) {
      await normalizeConcept(apiFns, freshConcept)
    }

    await applyUpdateResults({
      freshConcept,
      isAdmin,
      staleConcept,
      updatesInfo,
    })

    const { pendingHistory } = await refreshPanelData(PANEL_DATA.PENDING_HISTORY)

    const createdChildPayloads = updatesInfo.results
      .filter(result => result.field === CONCEPT.FIELD.CHILDREN && result.action === CONCEPT_STATE.CHILD.ADD)
      .reduce((acc, result) => ({ ...acc, [result.response.name]: result.response }), {})

    const { concept: updatedConcept, taxonomy: committedTaxonomy } = await conceptEditsRefresh(
      freshConcept,
      staleConcept,
      createdChildPayloads
    )

    await setConcept(updatedConcept, pendingHistory)
    setEditing(false)

    updateSelected({ concept: updatedConcept.name })

    return { concept: updatedConcept, taxonomy: committedTaxonomy }
  }, [
    conceptEditsRefresh,
    initialState,
    relabelConceptPaths,
    resetConceptPaths,
    setConcept,
    setEditing,
    stagedState,
    updateSelected,
    updatesContext,
  ])
}

export default useCommitStaged
