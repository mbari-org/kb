import { use } from 'react'

import { createActions } from '@/components/modal/conceptModalFactory'

import ConfigContext from '@/contexts/config/ConfigContext'
import ConceptContext from '@/contexts/panels/concepts/ConceptContext'
import ConceptStagedContext from '@/contexts/panels/concepts/ConceptStagedContext'
import ConceptModalContext from '@/contexts/panels/concepts/modal/ConceptModalContext'
import ConceptModalDataContext from '@/contexts/panels/concepts/modal/ConceptModalDataContext'
import PanelDataContext from '@/contexts/panel/data/PanelDataContext'
import PreferencesContext from '@/contexts/preferences/PreferencesContext'
import SelectedContext from '@/contexts/selected/SelectedContext'
import SelectedSettingsContext from '@/contexts/selected/SelectedSettingsContext'
import TaxonomyContext from '@/contexts/taxonomy/TaxonomyContext'
import UserContext from '@/contexts/user/UserContext'

import { applyResults, preSideEffects, postSideEffects } from './deletionSideEffects'

import useConceptUpdatePending from '@/contexts/panels/concepts/pending/useConceptUpdatePending'
import useCommitStaged from '@/contexts/panels/concepts/staged/save/useCommitStaged'
import { relatedDataCounts } from '@/components/kb/panels/concepts/concept/change/staged/name/relatedDataCounts'

import { deleteConceptById as apiDeleteConceptById, normalizeConcept } from '@/lib/api/concept'
import enqueueConceptMutation from '@/lib/concept/enqueueConceptMutation'
import { isStateModified } from '@/lib/concept/state/state'
import { pendingChild } from '@/lib/model/history'
import {
  deleteConcept as deleteTaxonomyConcept,
  getConcept as getTaxonomyConcept,
  insertConcept,
} from '@/lib/model/taxonomy'

import { PANEL_DATA } from '@/lib/constants/panelData.js'
import { CONCEPT_STATE } from '@/lib/constants/conceptState.js'
import { ACTION } from '@/lib/constants'
import { PENDING } from '@/lib/constants/pending.js'

import CONFIG from '@/lib/config'

const { PROCESSING } = CONFIG
const { CANCEL, CONFIRM, DELETE } = CONFIG.BUTTON

const DeleteConceptActions = () => {
  const { apiFns } = use(ConfigContext)
  const { concept, initialState, pending, setEditing } = use(ConceptContext)
  const { modifyConcept, stagedState } = use(ConceptStagedContext)
  const { closeModal, setModalData, withProcessing } = use(ConceptModalContext)
  const { modalData } = use(ConceptModalDataContext)
  const {
    ensureConceptRealizations,
    getReferences,
    invalidateConceptRealizations,
    refreshData: refreshPanelData,
    renameRealizationToConceptNames,
    setClearTemplateFilters,
    templates,
  } = use(PanelDataContext)
  const { savePreferences, updatePreferences } = use(PreferencesContext)
  const { concepts: conceptSelection, updateSelected } = use(SelectedContext)
  const { settings } = use(SelectedSettingsContext)
  const { taxonomy, updateTaxonomy } = use(TaxonomyContext)
  const { getPreferences, isAdmin } = use(UserContext)

  const updatePending = useConceptUpdatePending()
  const commitStaged = useCommitStaged()
  const hasStagedEdits = isStateModified({ initialState, stagedState })
  const commitForDelete = async () => {
    const committed = await commitStaged()
    const committedCounts = await relatedDataCounts({ apiFns, concept: committed.concept, getReferences })
    return { concept: committed.concept, relatedDataCounts: committedCounts, taxonomy: committed.taxonomy }
  }
  const pendingAdd = pendingChild(pending(PENDING.DATA.PARENT), concept.name)

  const isConfirm = modalData?.alertType === 'delete'

  if (!isConfirm) {
    const colors = ['main', 'cancel']
    const labels = [CANCEL, DELETE]
    const onAction = async label => {
      switch (label) {
        case CANCEL:
          closeModal()
          break

        case DELETE:
          setModalData(prev => ({ ...prev, alertType: 'delete' }))
          break

        default:
          throw new Error(`Invalid delete concept primary action: ${label}`)
      }
    }
    const disabled = [false, !modalData.isValid]
    return createActions({ colors, disabled, labels, onAction }, 'DeleteConceptActions:Primary')
  }

  const colors = ['main', 'cancel']
  const labels = [CANCEL, CONFIRM]
  const onAction = async label => {
    switch (label) {
      case CANCEL:
        closeModal()
        break

      case CONFIRM: {
        if (!isAdmin) {
          await withProcessing(
            () =>
              enqueueConceptMutation(async () => {
                if (hasStagedEdits) await commitStaged()
                await apiFns.apiWrite(apiDeleteConceptById, concept.id)
                await refreshPanelData(PANEL_DATA.PENDING_HISTORY)
                setEditing(false)
                closeModal(true)
              }),
            PROCESSING.DELETE,
            PROCESSING.ARG.CONCEPT
          )
          break
        }

        const { reassign } = modalData
        const deleteConceptContext = {
          apiFns,
          relatedDataCounts: modalData.relatedDataCounts,
          concept,
          ensureConceptRealizations,
          getPreferences,
          getReferences,
          invalidateConceptRealizations,
          reassign,
          refreshPanelData,
          renameRealizationToConceptNames,
          savePreferences,
          setClearTemplateFilters,
          settings,
          templates,
          updatePreferences,
        }

        if (modalData.pendingDelete) {
          await withProcessing(
            async () => {
              modifyConcept({ type: CONCEPT_STATE.INITIAL, update: { ...initialState } })
              const preDeleteResults = await preSideEffects(deleteConceptContext)
              await updatePending({ approval: PENDING.APPROVAL.ACCEPT, pendingIds: [modalData.pendingDelete.id] })
              const postDeleteResults = await postSideEffects(deleteConceptContext)
              await applyResults(refreshPanelData, { ...preDeleteResults, ...postDeleteResults })
              closeModal(true, () => setClearTemplateFilters(true))
            },
            PROCESSING.DELETE,
            PROCESSING.ARG.CONCEPT
          )
          break
        }

        if (pendingAdd?.action === ACTION.ADD) {
          await withProcessing(
            async () => {
              modifyConcept({ type: CONCEPT_STATE.INITIAL, update: { ...initialState } })
              const preDeleteResults = await preSideEffects(deleteConceptContext)
              await updatePending({ approval: PENDING.APPROVAL.REJECT, pendingIds: [pendingAdd.id] })
              const postDeleteResults = await postSideEffects(deleteConceptContext)
              await applyResults(refreshPanelData, { ...preDeleteResults, ...postDeleteResults })
              closeModal(true, () => setClearTemplateFilters(true))
            },
            PROCESSING.DELETE,
            PROCESSING.ARG.CONCEPT
          )
          break
        }

        await withProcessing(
          () =>
            enqueueConceptMutation(async () => {
              const target = hasStagedEdits
                ? await commitForDelete()
                : { concept, relatedDataCounts: modalData.relatedDataCounts, taxonomy }
              const targetContext = {
                ...deleteConceptContext,
                concept: target.concept,
                relatedDataCounts: target.relatedDataCounts,
              }
              const preDeleteResults = await preSideEffects(targetContext)
              const { closestConcept, taxonomy: updatedTaxonomy } = await deleteTaxonomyConcept(
                target.taxonomy,
                target.concept,
                apiFns
              )
              const postDeleteResults = await postSideEffects(targetContext)

              const results = { ...preDeleteResults, ...postDeleteResults }

              await applyResults(refreshPanelData, results)

              if (reassign) {
                const reassignedConcept = getTaxonomyConcept(updatedTaxonomy, reassign)
                if (reassignedConcept) {
                  await normalizeConcept(apiFns, reassignedConcept)
                  insertConcept(reassignedConcept, updatedTaxonomy.conceptMap, updatedTaxonomy.aliasMap)
                }
              }
              if (closestConcept && closestConcept.name !== reassign) {
                const closestInTaxonomy = getTaxonomyConcept(updatedTaxonomy, closestConcept.name)
                if (closestInTaxonomy) {
                  await normalizeConcept(apiFns, closestInTaxonomy)
                  insertConcept(closestInTaxonomy, updatedTaxonomy.conceptMap, updatedTaxonomy.aliasMap)
                }
              }

              updateTaxonomy(updatedTaxonomy)

              closeModal(true, () => {
                conceptSelection.removeName(target.concept.name)
                updateSelected({ concept: closestConcept.name })
                setClearTemplateFilters(true)
              })
            }),
          PROCESSING.DELETE,
          PROCESSING.ARG.CONCEPT
        )
        break
      }
      default:
        throw new Error(`Invalid delete concept confirm action: ${label}`)
    }
  }
  return createActions({ colors, labels, onAction }, 'DeleteConceptActions:Confirm')
}

export default DeleteConceptActions
