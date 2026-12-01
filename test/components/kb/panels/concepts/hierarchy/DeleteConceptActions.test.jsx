import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { ErrorBoundary } from 'react-error-boundary'
import { ThemeProvider } from '@mui/material/styles'

import kbTheme from '@/lib/theme'

import DeleteConceptActions from '@/components/kb/panels/concepts/concept/change/staged/name/delete/DeleteConceptActions'
import { RELATED_DATA_COUNTS } from '@/components/kb/panels/concepts/concept/change/staged/name/relatedDataCounts'
import ConceptEditingActions from '@/components/kb/panels/concepts/concept/ConceptEditingActions'
import useConceptPending from '@/contexts/panels/concepts/pending/useConceptPending'

import { renameToConceptAssociations } from '@/lib/api/associations'
import { deleteConceptById as apiDeleteConceptById } from '@/lib/api/concept'
import { ACTION, CONCEPT, HISTORY_FIELD } from '@/lib/constants'
import { CONCEPT_STATE } from '@/lib/constants/conceptState.js'
import { PANEL_DATA } from '@/lib/constants/panelData.js'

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

import CONFIG from '@/lib/config'

const { PROCESSING } = CONFIG

const applyResultsMock = vi.fn()
const preSideEffectsMock = vi.fn()
const postSideEffectsMock = vi.fn()
const deleteTaxonomyConceptMock = vi.fn()
const getTaxonomyConceptMock = vi.fn()
const insertConceptMock = vi.fn()
const normalizeConceptMock = vi.fn()
const submitStagedMock = vi.fn()
const applyRenameSideEffectsMock = vi.fn()
const applyUpdateResultsMock = vi.fn()
const relatedDataCountsMock = vi.fn()

vi.mock('@/contexts/panels/concepts/staged/save/submitStaged', () => ({
  default: (...args) => submitStagedMock(...args),
}))

vi.mock('@/contexts/panels/concepts/staged/save/applyRenameSideEffects', () => ({
  default: (...args) => applyRenameSideEffectsMock(...args),
}))

vi.mock('@/contexts/panels/concepts/staged/save/applyUpdateResults', () => ({
  default: (...args) => applyUpdateResultsMock(...args),
}))

vi.mock('@/components/kb/panels/concepts/concept/change/staged/name/relatedDataCounts', async importOriginal => {
  const actual = await importOriginal()
  return {
    ...actual,
    relatedDataCounts: (...args) => relatedDataCountsMock(...args),
  }
})

vi.mock('@/components/kb/panels/concepts/concept/change/staged/name/delete/deletionSideEffects', () => ({
  applyResults: (...args) => applyResultsMock(...args),
  preSideEffects: (...args) => preSideEffectsMock(...args),
  postSideEffects: (...args) => postSideEffectsMock(...args),
}))

vi.mock('@/lib/model/taxonomy', async importOriginal => {
  const actual = await importOriginal()
  return {
    ...actual,
    deleteConcept: (...args) => deleteTaxonomyConceptMock(...args),
    getConcept: (...args) => getTaxonomyConceptMock(...args),
    insertConcept: (...args) => insertConceptMock(...args),
  }
})

vi.mock('@/lib/api/concept', async importOriginal => {
  const actual = await importOriginal()
  return {
    ...actual,
    normalizeConcept: (...args) => normalizeConceptMock(...args),
  }
})

describe('DeleteConceptActions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('runs the delete flow through withProcessing when Confirm is clicked', async () => {
    const concept = { name: 'doomed', parent: 'root' }
    const initialState = { name: { action: 'None', value: 'doomed' } }
    const modifyConcept = vi.fn()
    const updatedTaxonomy = { conceptMap: {}, aliasMap: {} }
    const closestConcept = { name: 'sibling' }

    const closeModal = vi.fn((confirmed, onComplete) => onComplete?.())
    const refreshData = vi.fn(async () => ({}))
    const removeName = vi.fn()
    const setClearTemplateFilters = vi.fn()
    const updateSelected = vi.fn()
    const updateTaxonomy = vi.fn()
    const withProcessing = vi.fn(async work => work())

    preSideEffectsMock.mockImplementation(async () => ({}))
    postSideEffectsMock.mockImplementation(async () => ({}))
    deleteTaxonomyConceptMock.mockImplementation(async () => ({
      closestConcept,
      taxonomy: updatedTaxonomy,
    }))
    getTaxonomyConceptMock.mockImplementation(() => ({ name: 'sibling' }))
    normalizeConceptMock.mockImplementation(async () => ({}))
    applyResultsMock.mockImplementation(async () => ({}))

    render(
      <ThemeProvider theme={kbTheme}>
        <ConfigContext.Provider value={{ apiFns: { apiPayload: vi.fn(), apiWrite: vi.fn() } }}>
          <ConceptContext.Provider value={{ concept, initialState, pending: () => [] }}>
            <ConceptStagedContext.Provider value={{ confirmReset: null, modifyConcept }}>
              <ConceptModalContext.Provider value={{ closeModal, setModalData: vi.fn(), withProcessing }}>
                <ConceptModalDataContext.Provider
                  value={{ modalData: { alertType: 'delete', isValid: true, reassign: null, relatedDataCounts: [] } }}
                >
                  <PanelDataContext.Provider
                    value={{
                      ensureConceptRealizations: vi.fn(async () => []),
                      getReferences: vi.fn(),
                      invalidateConceptRealizations: vi.fn(),
                      refreshData,
                      renameRealizationToConceptNames: vi.fn(),
                      setClearTemplateFilters,
                      templates: [],
                    }}
                  >
                    <PreferencesContext.Provider value={{ savePreferences: vi.fn(), updatePreferences: vi.fn() }}>
                      <SelectedContext.Provider value={{ concepts: { removeName }, updateSelected }}>
                        <SelectedSettingsContext.Provider value={{ settings: {} }}>
                          <TaxonomyContext.Provider value={{ taxonomy: {}, updateTaxonomy }}>
                            <UserContext.Provider value={{ getPreferences: vi.fn(), isAdmin: true }}>
                              <ErrorBoundary fallback={null}><DeleteConceptActions /></ErrorBoundary>
                            </UserContext.Provider>
                          </TaxonomyContext.Provider>
                        </SelectedSettingsContext.Provider>
                      </SelectedContext.Provider>
                    </PreferencesContext.Provider>
                  </PanelDataContext.Provider>
                </ConceptModalDataContext.Provider>
              </ConceptModalContext.Provider>
            </ConceptStagedContext.Provider>
          </ConceptContext.Provider>
        </ConfigContext.Provider>
      </ThemeProvider>
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: CONFIG.BUTTON.CONFIRM }))

    await waitFor(() => {
      expect(updateTaxonomy).toHaveBeenCalledWith(updatedTaxonomy)
    })

    expect(withProcessing).toHaveBeenCalledWith(expect.any(Function), PROCESSING.DELETE, PROCESSING.ARG.CONCEPT)
    expect(deleteTaxonomyConceptMock).toHaveBeenCalled()
    expect(modifyConcept).not.toHaveBeenCalled()
    expect(closeModal).toHaveBeenCalledWith(true, expect.any(Function))
    expect(removeName).toHaveBeenCalledWith('doomed')
    expect(updateSelected).toHaveBeenCalledWith({ concept: 'sibling' })
    expect(setClearTemplateFilters).toHaveBeenCalledWith(true)
  })

  it('leaves the concept in the taxonomy and refreshes pending history for a non-admin delete', async () => {
    const concept = { id: 42, name: 'doomed', parent: 'root' }
    const pendingDeletion = {
      concept: 'root',
      field: HISTORY_FIELD.CHILD,
      action: ACTION.DELETE,
      oldValue: concept.name,
    }

    const apiWrite = vi.fn(async () => ({}))
    const closeModal = vi.fn()
    const refreshData = vi.fn(async () => ({}))
    const setModal = vi.fn()
    const updateSelected = vi.fn()
    const updateTaxonomy = vi.fn()
    const withProcessing = vi.fn(async work => work())

    const EditingState = () => {
      const [isEditing, setEditing] = useState(true)
      const { pending, setPendingConfirm } = useConceptPending(concept)

      return (
        <ConceptContext.Provider value={{ concept, initialState: null, isEditing, pending, setEditing, setPendingConfirm }}>
          <ConceptStagedContext.Provider value={{ confirmReset: null, modifyConcept: vi.fn() }}>
            <div data-testid='editing-actions'>
              <ConceptEditingActions />
            </div>
            <ErrorBoundary fallback={null}><DeleteConceptActions /></ErrorBoundary>
          </ConceptStagedContext.Provider>
        </ConceptContext.Provider>
      )
    }

    const PanelState = () => {
      const [pendingHistory, setPendingHistory] = useState([])
      const refreshPanelData = async key => {
        await refreshData(key)
        setPendingHistory([pendingDeletion])
      }

      return (
        <PanelDataContext.Provider
          value={{
            ensureConceptRealizations: vi.fn(async () => []),
            getReferences: vi.fn(),
            invalidateConceptRealizations: vi.fn(),
            pendingHistory,
            refreshData: refreshPanelData,
            renameRealizationToConceptNames: vi.fn(),
            setClearTemplateFilters: vi.fn(),
            templates: [],
          }}
        >
          <EditingState />
        </PanelDataContext.Provider>
      )
    }

    render(
      <ThemeProvider theme={kbTheme}>
        <ConfigContext.Provider value={{ apiFns: { apiWrite } }}>
          <ConceptModalContext.Provider value={{ closeModal, setModal, setModalData: vi.fn(), withProcessing }}>
            <ConceptModalDataContext.Provider
              value={{ modalData: { alertType: 'delete', isValid: true, reassign: null, relatedDataCounts: [] } }}
            >
              <PreferencesContext.Provider value={{ savePreferences: vi.fn(), updatePreferences: vi.fn() }}>
                <SelectedContext.Provider value={{ concepts: { removeName: vi.fn() }, updateSelected }}>
                  <SelectedSettingsContext.Provider value={{ settings: {} }}>
                    <TaxonomyContext.Provider value={{ taxonomy: {}, updateTaxonomy }}>
                      <UserContext.Provider value={{ getPreferences: vi.fn(), isAdmin: false, isReadOnly: false }}>
                        <PanelState />
                      </UserContext.Provider>
                    </TaxonomyContext.Provider>
                  </SelectedSettingsContext.Provider>
                </SelectedContext.Provider>
              </PreferencesContext.Provider>
            </ConceptModalDataContext.Provider>
          </ConceptModalContext.Provider>
        </ConfigContext.Provider>
      </ThemeProvider>
    )

    const user = userEvent.setup()
    const editingActions = within(screen.getByTestId('editing-actions'))
    expect(editingActions.getByRole('button', { name: CONFIG.BUTTON.CANCEL })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: CONFIG.BUTTON.CONFIRM }))

    await waitFor(() => {
      expect(closeModal).toHaveBeenCalledWith(true)
    })
    const pendingButton = await editingActions.findByRole('button', { name: CONFIG.BUTTON.PENDING })
    expect(editingActions.getAllByRole('button')).toEqual([pendingButton])
    expect(pendingButton).toBeEnabled()
    expect(editingActions.queryByRole('button', { name: CONFIG.BUTTON.EDIT })).not.toBeInTheDocument()
    expect(editingActions.queryByRole('button', { name: CONFIG.BUTTON.SAVE })).not.toBeInTheDocument()
    expect(editingActions.queryByRole('button', { name: CONFIG.BUTTON.CANCEL })).not.toBeInTheDocument()
    await user.click(pendingButton)
    expect(setModal).toHaveBeenCalled()

    expect(apiWrite).toHaveBeenCalledWith(apiDeleteConceptById, 42)
    expect(refreshData).toHaveBeenCalledWith(PANEL_DATA.PENDING_HISTORY)
    expect(deleteTaxonomyConceptMock).not.toHaveBeenCalled()
    expect(updateTaxonomy).not.toHaveBeenCalled()
    expect(updateSelected).not.toHaveBeenCalled()
  })

  const renderConfirmStep = ({ apiWrite, isAdmin, reassign = null, relatedDataCounts = [] }) => {
    const concept = { id: 42, name: 'doomed', parent: 'root' }
    const spies = {
      closeModal: vi.fn(),
      fallbackRender: vi.fn(() => <div>boundary</div>),
      modifyConcept: vi.fn(),
      refreshData: vi.fn(async () => ({})),
      updateTaxonomy: vi.fn(),
      withProcessing: vi.fn(async work => work()),
    }

    render(
      <ThemeProvider theme={kbTheme}>
        <ErrorBoundary fallbackRender={spies.fallbackRender}>
          <ConfigContext.Provider value={{ apiFns: { apiWrite } }}>
            <ConceptContext.Provider
              value={{ concept, initialState: { name: { action: 'None', value: 'doomed' } }, pending: () => [] }}
            >
              <ConceptStagedContext.Provider value={{ confirmReset: null, modifyConcept: spies.modifyConcept }}>
                <ConceptModalContext.Provider
                  value={{ closeModal: spies.closeModal, setModalData: vi.fn(), withProcessing: spies.withProcessing }}
                >
                  <ConceptModalDataContext.Provider
                    value={{ modalData: { alertType: 'delete', isValid: true, reassign, relatedDataCounts } }}
                  >
                    <PanelDataContext.Provider
                      value={{
                        ensureConceptRealizations: vi.fn(async () => []),
                        getReferences: vi.fn(),
                        invalidateConceptRealizations: vi.fn(),
                        refreshData: spies.refreshData,
                        renameRealizationToConceptNames: vi.fn(),
                        setClearTemplateFilters: vi.fn(),
                        templates: [],
                      }}
                    >
                      <PreferencesContext.Provider value={{ savePreferences: vi.fn(), updatePreferences: vi.fn() }}>
                        <SelectedContext.Provider value={{ concepts: { removeName: vi.fn() }, updateSelected: vi.fn() }}>
                          <SelectedSettingsContext.Provider value={{ settings: {} }}>
                            <TaxonomyContext.Provider value={{ taxonomy: {}, updateTaxonomy: spies.updateTaxonomy }}>
                              <UserContext.Provider value={{ getPreferences: vi.fn(), isAdmin }}>
                                <DeleteConceptActions />
                              </UserContext.Provider>
                            </TaxonomyContext.Provider>
                          </SelectedSettingsContext.Provider>
                        </SelectedContext.Provider>
                      </PreferencesContext.Provider>
                    </PanelDataContext.Provider>
                  </ConceptModalDataContext.Provider>
                </ConceptModalContext.Provider>
              </ConceptStagedContext.Provider>
            </ConceptContext.Provider>
          </ConfigContext.Provider>
        </ErrorBoundary>
      </ThemeProvider>
    )

    return spies
  }

  it('does not delete the concept when a reassignment write fails, and surfaces the error', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const { preSideEffects: actualPreSideEffects } = await vi.importActual(
        '@/components/kb/panels/concepts/concept/change/staged/name/delete/deletionSideEffects'
      )
      preSideEffectsMock.mockImplementation((...args) => actualPreSideEffects(...args))
      const apiWrite = vi.fn(async () => {
        throw { title: 'Server Error', message: 'boom', details: {}, status: 500 }
      })

      const spies = renderConfirmStep({
        apiWrite,
        isAdmin: true,
        reassign: 'wolf',
        relatedDataCounts: [{ title: RELATED_DATA_COUNTS.ASSOCIATIONS, value: 1 }],
      })

      const user = userEvent.setup()
      await user.click(screen.getByRole('button', { name: CONFIG.BUTTON.CONFIRM }))

      await waitFor(() => expect(spies.fallbackRender).toHaveBeenCalled())
      expect(spies.fallbackRender.mock.calls[0][0].error).toMatchObject({ message: 'boom', status: 500 })
      expect(apiWrite).toHaveBeenCalledWith(renameToConceptAssociations, { old: 'doomed', new: 'wolf' })
      expect(deleteTaxonomyConceptMock).not.toHaveBeenCalled()
      expect(spies.updateTaxonomy).not.toHaveBeenCalled()
      expect(spies.closeModal).not.toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('keeps the concept and staged edits when the non-admin delete request fails', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const apiWrite = vi.fn(async () => {
        throw { title: 'Server Error', message: 'boom', details: {}, status: 500 }
      })

      const spies = renderConfirmStep({ apiWrite, isAdmin: false })

      const user = userEvent.setup()
      await user.click(screen.getByRole('button', { name: CONFIG.BUTTON.CONFIRM }))

      await waitFor(() => expect(spies.fallbackRender).toHaveBeenCalled())
      expect(apiWrite).toHaveBeenCalledWith(apiDeleteConceptById, 42)
      expect(spies.refreshData).not.toHaveBeenCalled()
      expect(spies.modifyConcept).not.toHaveBeenCalled()
      expect(spies.closeModal).not.toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('saves staged edits before a non-admin delete request instead of discarding them', async () => {
    const order = []
    const concept = {
      id: 42,
      name: 'A',
      parent: 'root',
      alternateNames: [],
      children: [],
      media: [],
      realizations: [],
      templates: [],
    }
    const initialState = { author: { action: 'None', value: '' }, deleteConcept: false }
    const stagedState = { ...initialState, author: { action: CONCEPT_STATE.AUTHOR, value: 'maint' } }
    const updatedConcept = { ...concept, name: 'B' }
    const updatesInfo = {
      hasUpdated: field => field === CONCEPT.FIELD.NAME,
      results: [],
      updatedValue: field => (field === CONCEPT.FIELD.NAME ? { value: 'B' } : undefined),
    }

    submitStagedMock.mockImplementation(async () => {
      order.push('submitStaged')
      return updatesInfo
    })
    applyRenameSideEffectsMock.mockImplementation(async () => {
      order.push('applyRenameSideEffects')
    })
    applyUpdateResultsMock.mockImplementation(async () => {
      order.push('applyUpdateResults')
    })

    const apiWrite = vi.fn(async () => {
      order.push('delete')
    })
    const closeModal = vi.fn()
    const modifyConcept = vi.fn()
    const refreshData = vi.fn(async () => ({ pendingHistory: [] }))
    const setConcept = vi.fn(async () => {
      order.push('setConcept')
    })
    const updateSelected = vi.fn()
    const conceptEditsRefresh = vi.fn(async () => ({ concept: updatedConcept }))
    const withProcessing = vi.fn(async work => work())

    render(
      <ThemeProvider theme={kbTheme}>
        <ConfigContext.Provider value={{ apiFns: { apiWrite } }}>
          <ConceptContext.Provider
            value={{
              concept,
              initialState,
              pending: () => [],
              relabelConceptPaths: vi.fn(),
              resetConceptPaths: vi.fn(),
              setConcept,
              setEditing: vi.fn(),
            }}
          >
            <ConceptStagedContext.Provider value={{ confirmReset: null, modifyConcept, stagedState }}>
              <ConceptModalContext.Provider value={{ closeModal, setModalData: vi.fn(), withProcessing }}>
                <ConceptModalDataContext.Provider
                  value={{ modalData: { alertType: 'delete', isValid: true, reassign: null, relatedDataCounts: [] } }}
                >
                  <PanelDataContext.Provider value={{ getReferences: vi.fn(), refreshData, templates: [] }}>
                    <PreferencesContext.Provider value={{ savePreferences: vi.fn(), updatePreferences: vi.fn() }}>
                      <SelectedContext.Provider value={{ concepts: { removeName: vi.fn() }, updateSelected }}>
                        <SelectedSettingsContext.Provider value={{ settings: {}, getSettings: vi.fn(() => ({})) }}>
                          <TaxonomyContext.Provider
                            value={{ conceptEditsRefresh, taxonomy: {}, updateTaxonomy: vi.fn() }}
                          >
                            <UserContext.Provider value={{ getPreferences: vi.fn(), isAdmin: false }}>
                              <ErrorBoundary fallback={null}><DeleteConceptActions /></ErrorBoundary>
                            </UserContext.Provider>
                          </TaxonomyContext.Provider>
                        </SelectedSettingsContext.Provider>
                      </SelectedContext.Provider>
                    </PreferencesContext.Provider>
                  </PanelDataContext.Provider>
                </ConceptModalDataContext.Provider>
              </ConceptModalContext.Provider>
            </ConceptStagedContext.Provider>
          </ConceptContext.Provider>
        </ConfigContext.Provider>
      </ThemeProvider>
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: CONFIG.BUTTON.CONFIRM }))

    await waitFor(() => expect(closeModal).toHaveBeenCalledWith(true))
    expect(submitStagedMock).toHaveBeenCalledWith(initialState, stagedState, expect.any(Object))
    expect(setConcept).toHaveBeenCalledWith(updatedConcept, [])
    expect(updateSelected).toHaveBeenCalledWith({ concept: 'B' })
    expect(apiWrite).toHaveBeenCalledWith(apiDeleteConceptById, 42)
    expect(order).toEqual(['submitStaged', 'applyRenameSideEffects', 'applyUpdateResults', 'setConcept', 'delete'])
    expect(modifyConcept).not.toHaveBeenCalled()
  })

  it('commits staged edits, recounts related data, and deletes the committed concept as admin', async () => {
    const order = []
    const concept = {
      id: 42,
      name: 'A',
      parent: 'root',
      alternateNames: [],
      children: [],
      media: [],
      realizations: [],
      templates: [],
    }
    const updatedConcept = { ...concept, name: 'B' }
    const initialState = { author: { action: 'None', value: '' }, deleteConcept: false }
    const stagedState = { ...initialState, author: { action: CONCEPT_STATE.AUTHOR, value: 'maint' } }
    const oldTaxonomy = { conceptMap: {}, aliasMap: {}, names: ['A'] }
    const committedTaxonomy = { conceptMap: {}, aliasMap: {}, names: ['B'] }
    const updatedTaxonomy = { conceptMap: {}, aliasMap: {}, names: [] }
    const recounts = [{ title: RELATED_DATA_COUNTS.ANNOTATIONS, value: 2 }]
    const updatesInfo = {
      hasUpdated: field => field === CONCEPT.FIELD.NAME,
      results: [],
      updatedValue: field => (field === CONCEPT.FIELD.NAME ? { value: 'B' } : undefined),
    }

    submitStagedMock.mockImplementation(async () => {
      order.push('submitStaged')
      return updatesInfo
    })
    applyRenameSideEffectsMock.mockImplementation(async () => {
      order.push('applyRenameSideEffects')
    })
    applyUpdateResultsMock.mockImplementation(async () => {
      order.push('applyUpdateResults')
    })
    relatedDataCountsMock.mockImplementation(async () => {
      order.push('relatedDataCounts')
      return recounts
    })
    preSideEffectsMock.mockImplementation(async () => {
      order.push('preSideEffects')
      return {}
    })
    postSideEffectsMock.mockImplementation(async () => ({}))
    deleteTaxonomyConceptMock.mockImplementation(async () => {
      order.push('deleteTaxonomyConcept')
      return { closestConcept: { name: 'sibling' }, taxonomy: updatedTaxonomy }
    })
    getTaxonomyConceptMock.mockImplementation(() => ({ name: 'sibling' }))
    normalizeConceptMock.mockImplementation(async () => ({}))
    applyResultsMock.mockImplementation(async () => ({}))

    const apiWrite = vi.fn()
    const closeModal = vi.fn((_confirmed, onComplete) => onComplete?.())
    const modifyConcept = vi.fn()
    const refreshData = vi.fn(async () => ({ pendingHistory: [] }))
    const removeName = vi.fn()
    const setClearTemplateFilters = vi.fn()
    const setConcept = vi.fn(async () => {
      order.push('setConcept')
    })
    const updateSelected = vi.fn()
    const updateTaxonomy = vi.fn()
    const conceptEditsRefresh = vi.fn(async () => ({ concept: updatedConcept, taxonomy: committedTaxonomy }))
    const getReferences = vi.fn(() => [])
    const withProcessing = vi.fn(async work => work())

    render(
      <ThemeProvider theme={kbTheme}>
        <ErrorBoundary fallback={null}>
          <ConfigContext.Provider value={{ apiFns: { apiWrite } }}>
            <ConceptContext.Provider
              value={{
                concept,
                initialState,
                pending: () => [],
                relabelConceptPaths: vi.fn(),
                resetConceptPaths: vi.fn(),
                setConcept,
                setEditing: vi.fn(),
              }}
            >
              <ConceptStagedContext.Provider value={{ confirmReset: null, modifyConcept, stagedState }}>
                <ConceptModalContext.Provider value={{ closeModal, setModalData: vi.fn(), withProcessing }}>
                  <ConceptModalDataContext.Provider
                    value={{ modalData: { alertType: 'delete', isValid: true, reassign: null, relatedDataCounts: [] } }}
                  >
                    <PanelDataContext.Provider
                      value={{
                        ensureConceptRealizations: vi.fn(async () => []),
                        getReferences,
                        invalidateConceptRealizations: vi.fn(),
                        refreshData,
                        renameRealizationToConceptNames: vi.fn(),
                        setClearTemplateFilters,
                        templates: [],
                      }}
                    >
                      <PreferencesContext.Provider value={{ savePreferences: vi.fn(), updatePreferences: vi.fn() }}>
                        <SelectedContext.Provider value={{ concepts: { removeName }, updateSelected }}>
                          <SelectedSettingsContext.Provider value={{ settings: {}, getSettings: vi.fn(() => ({})) }}>
                            <TaxonomyContext.Provider
                              value={{ conceptEditsRefresh, taxonomy: oldTaxonomy, updateTaxonomy }}
                            >
                              <UserContext.Provider value={{ getPreferences: vi.fn(), isAdmin: true }}>
                                <DeleteConceptActions />
                              </UserContext.Provider>
                            </TaxonomyContext.Provider>
                          </SelectedSettingsContext.Provider>
                        </SelectedContext.Provider>
                      </PreferencesContext.Provider>
                    </PanelDataContext.Provider>
                  </ConceptModalDataContext.Provider>
                </ConceptModalContext.Provider>
              </ConceptStagedContext.Provider>
            </ConceptContext.Provider>
          </ConfigContext.Provider>
        </ErrorBoundary>
      </ThemeProvider>
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: CONFIG.BUTTON.CONFIRM }))

    await waitFor(() => expect(removeName).toHaveBeenCalledWith('B'))
    expect(relatedDataCountsMock).toHaveBeenCalledWith({
      apiFns: expect.any(Object),
      concept: updatedConcept,
      getReferences,
    })
    expect(preSideEffectsMock).toHaveBeenCalledWith(
      expect.objectContaining({ concept: updatedConcept, relatedDataCounts: recounts })
    )
    expect(deleteTaxonomyConceptMock).toHaveBeenCalledWith(committedTaxonomy, updatedConcept, expect.any(Object))
    expect(updateTaxonomy).toHaveBeenCalledWith(updatedTaxonomy)
    expect(updateSelected).toHaveBeenCalledWith({ concept: 'sibling' })
    expect(modifyConcept).not.toHaveBeenCalled()
    expect(order).toEqual([
      'submitStaged',
      'applyRenameSideEffects',
      'applyUpdateResults',
      'setConcept',
      'relatedDataCounts',
      'preSideEffects',
      'deleteTaxonomyConcept',
    ])
  })
})
