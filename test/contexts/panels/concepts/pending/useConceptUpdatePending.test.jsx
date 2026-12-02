import { renderHook, act } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'

import ConfigContext from '@/contexts/config/ConfigContext'
import PanelDataContext from '@/contexts/panel/data/PanelDataContext'
import ConceptContext from '@/contexts/panels/concepts/ConceptContext'
import ConceptModalContext from '@/contexts/panels/concepts/modal/ConceptModalContext'
import SelectedContext from '@/contexts/selected/SelectedContext'
import TaxonomyContext from '@/contexts/taxonomy/TaxonomyContext'

import useConceptUpdatePending from '@/contexts/panels/concepts/pending/useConceptUpdatePending'

import { PENDING } from '@/lib/constants/pending.js'
import CONFIG from '@/lib/config'

const processPendingApprovalMock = vi.fn()
const relatedDataCountsMock = vi.fn()
const performReassignmentsMock = vi.fn()
const showBoundaryMock = vi.fn()
const approvedBatches = () =>
  processPendingApprovalMock.mock.calls.map(([{ approval, items }]) => [approval, items.map(({ id }) => id)])

vi.mock('react-error-boundary', () => ({
  useErrorBoundary: () => ({ showBoundary: showBoundaryMock }),
}))

vi.mock('@/lib/concept/pending/processPendingApproval', () => ({
  default: (...args) => processPendingApprovalMock(...args),
}))

vi.mock('@/components/kb/panels/concepts/concept/change/staged/name/relatedDataCounts', () => ({
  performReassignments: (...args) => performReassignmentsMock(...args),
  relatedDataCounts: (...args) => relatedDataCountsMock(...args),
}))

const { PROCESSING } = CONFIG
const { REASSIGN, NAME_ONLY } = CONFIG.CONCEPT.CHANGE_NAME

describe('useConceptUpdatePending', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const buildWrapper = ({ closestConcept = vi.fn(), conceptEditsRefresh, getConcept, isDescendant = vi.fn(() => false), pendingHistory = [], pendingItems, parentPendingItems = [], refreshData, setConcept, updateSelected, withProcessing }) => {
    const staleConcept = { name: 'pending-concept', parent: 'root' }
    const pending = vi.fn(key => {
      if (key === PENDING.DATA.CONCEPT) return pendingItems
      if (key === PENDING.DATA.PARENT) return parentPendingItems
      return []
    })

    const wrapper = ({ children }) => (
      <ConfigContext.Provider value={{ apiFns: { apiPayload: vi.fn() } }}>
        <PanelDataContext.Provider value={{ pendingHistory, refreshData }}>
          <SelectedContext.Provider value={{ concepts: { removeName: vi.fn() }, updateSelected }}>
            <TaxonomyContext.Provider value={{ closestConcept, conceptEditsRefresh, getConcept, isDescendant, loadConcept: vi.fn() }}>
              <ConceptModalContext.Provider value={{ withProcessing }}>
                <ConceptContext.Provider value={{ concept: staleConcept, pending, setConcept }}>
                  {children}
                </ConceptContext.Provider>
              </ConceptModalContext.Provider>
            </TaxonomyContext.Provider>
          </SelectedContext.Provider>
        </PanelDataContext.Provider>
      </ConfigContext.Provider>
    )

    return { staleConcept, wrapper }
  }

  it('applies the optimistic concept returned by processPendingApproval', async () => {
    const pendingItem = { id: 'p1', concept: 'pending-concept' }
    const secondItem = { id: 'p2', concept: 'pending-concept' }
    const optimisticConcept = { name: 'pending-concept', parent: 'root' }
    const pendingHistory = [{ id: 'p1' }]

    const setConcept = vi.fn(async () => {})
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: { 'pending-concept': optimisticConcept },
      removed: [],
      pendingHistory,
      updated: ['pending-concept'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(),
      pendingItems: [pendingItem, secondItem],
      refreshData: vi.fn(),
      setConcept,
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    let remaining
    await act(async () => {
      remaining = await result.current({ approval: 'accept', pendingIds: ['p1'] })
    })

    expect(withProcessing).toHaveBeenCalledWith(
      expect.any(Function),
      PROCESSING.UPDATE,
      `${PROCESSING.ARG.PENDING}: accept`,
      { delayMs: 0 }
    )
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'accept',
        items: [pendingItem],
      })
    )
    expect(setConcept).toHaveBeenCalledWith(optimisticConcept, pendingHistory)
    expect(remaining).toBe(true)
  })

  it('keeps the modal open when a listed item remains after a rename approves its dependent child add', async () => {
    const renameItem = {
      id: 'rename',
      concept: 'pending-concept',
      field: 'ConceptName',
      action: 'Edit',
      oldValue: 'child-a',
      newValue: 'pending-concept',
      creationTimestamp: '2026-11-30T16:17:00Z',
    }
    const aliasItem = {
      id: 'alias',
      concept: 'pending-concept',
      field: 'ConceptName',
      action: 'Add',
      newValue: 'Alias - A',
      creationTimestamp: '2026-11-30T16:17:00Z',
    }
    const addChild = {
      id: 'add',
      concept: 'root',
      field: 'Concept.child',
      action: 'Add',
      newValue: 'pending-concept',
      recordedName: 'child-a',
      creationTimestamp: '2026-11-30T16:16:00Z',
    }
    const optimisticConcept = { name: 'pending-concept', parent: 'root' }

    const setConcept = vi.fn(async () => {})
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: { 'pending-concept': optimisticConcept },
      removed: [],
      pendingHistory: [aliasItem],
      updated: ['pending-concept'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(),
      pendingHistory: [renameItem, aliasItem, addChild],
      pendingItems: [renameItem, aliasItem],
      parentPendingItems: [addChild],
      refreshData: vi.fn(),
      setConcept,
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    let remaining
    await act(async () => {
      remaining = await result.current({ approval: PENDING.APPROVAL.ACCEPT, pendingIds: ['rename'] })
    })

    expect(approvedBatches()).toEqual([[PENDING.APPROVAL.ACCEPT, ['add', 'rename']]])
    expect(setConcept).toHaveBeenCalledWith(optimisticConcept, [aliasItem])
    expect(remaining).toBe(true)
  })

  it('falls back to reloading the concept from taxonomy when no optimistic concept is returned', async () => {
    const pendingItem = { id: 'p1', concept: 'pending-concept' }
    const refreshedConcept = { name: 'pending-concept', parent: 'root' }
    const pendingHistory = []

    const getConcept = vi.fn(() => refreshedConcept)
    const setConcept = vi.fn(async () => {})
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      removed: [],
      pendingHistory,
      updated: ['pending-concept'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept,
      pendingItems: [pendingItem],
      refreshData: vi.fn(),
      setConcept,
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    let remaining
    await act(async () => {
      remaining = await result.current({ approval: 'reject', pendingIds: ['p1'] })
    })

    expect(getConcept).toHaveBeenCalledWith('pending-concept')
    expect(setConcept).toHaveBeenCalledWith(refreshedConcept, pendingHistory)
    expect(remaining).toBe(false)
  })

  it('resolves parent-owned child records and selects the parent when the concept was deleted', async () => {
    const childDeleteItem = {
      id: 'p9',
      concept: 'root',
      field: 'Concept.child',
      action: 'Delete',
      oldValue: 'pending-concept',
    }
    const pendingHistory = []

    const getConcept = vi.fn(() => null)
    const setConcept = vi.fn(async () => {})
    const updateSelected = vi.fn()
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      removed: ['pending-concept'],
      pendingHistory,
      updated: ['root'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept,
      pendingItems: [],
      parentPendingItems: [childDeleteItem],
      refreshData: vi.fn(),
      setConcept,
      updateSelected,
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    let remaining
    await act(async () => {
      remaining = await result.current({ approval: 'approve', pendingIds: ['p9'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledTimes(1)
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'approve',
        items: [childDeleteItem],
      })
    )
    expect(setConcept).not.toHaveBeenCalled()
    expect(updateSelected).toHaveBeenCalledWith({ concept: 'root' })
    expect(remaining).toBe(false)
  })

  it('approves a delete without acting on the concept\'s other pending items', async () => {
    const mediaItem = { id: 'p1', concept: 'pending-concept', field: 'Media', action: 'Edit' }
    const rankItem = { id: 'p2', concept: 'pending-concept', field: 'Rank', action: 'Edit' }
    const childDeleteItem = {
      id: 'p9',
      concept: 'root',
      field: 'Concept.child',
      action: 'Delete',
      oldValue: 'pending-concept',
    }

    const getConcept = vi.fn(() => null)
    const updateSelected = vi.fn()
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      removed: ['pending-concept'],
      pendingHistory: [],
      updated: ['root'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept,
      pendingHistory: [mediaItem, rankItem, childDeleteItem],
      pendingItems: [mediaItem, rankItem],
      parentPendingItems: [childDeleteItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected,
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    let remaining
    await act(async () => {
      remaining = await result.current({ approval: 'approve', pendingIds: ['p9'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledTimes(1)
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'approve',
        items: [childDeleteItem],
      })
    )
    expect(updateSelected).toHaveBeenCalledWith({ concept: 'root' })
    expect(remaining).toBe(false)
  })

  it('approves all items with the delete approved last', async () => {
    const mediaItem = { id: 'p1', concept: 'pending-concept', field: 'Media', action: 'Edit' }
    const rankItem = { id: 'p2', concept: 'pending-concept', field: 'Rank', action: 'Edit' }
    const childDeleteItem = {
      id: 'p9',
      concept: 'root',
      field: 'Concept.child',
      action: 'Delete',
      oldValue: 'pending-concept',
    }

    const getConcept = vi.fn()
    const setConcept = vi.fn(async () => {})
    const updateSelected = vi.fn()
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: { 'pending-concept': { name: 'pending-concept', parent: 'root' } },
      removed: ['pending-concept'],
      pendingHistory: [],
      updated: ['pending-concept', 'root'],
    }))

    const { wrapper } = buildWrapper({
      closestConcept: vi.fn(() => ({ name: 'CDF' })),
      conceptEditsRefresh: vi.fn(),
      getConcept,
      pendingHistory: [mediaItem, rankItem, childDeleteItem],
      pendingItems: [mediaItem, rankItem],
      parentPendingItems: [childDeleteItem],
      refreshData: vi.fn(),
      setConcept,
      updateSelected,
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: 'approve', pendingIds: ['p9', 'p1', 'p2'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledTimes(1)
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'approve',
        items: [mediaItem, rankItem, childDeleteItem],
      })
    )
    expect(setConcept).not.toHaveBeenCalled()
    expect(updateSelected).toHaveBeenCalledWith({ concept: 'CDF' })
  })

  it('rejects all items with the delete rejected last', async () => {
    const mediaItem = { id: 'p1', concept: 'pending-concept', field: 'Media', action: 'Edit' }
    const rankItem = { id: 'p2', concept: 'pending-concept', field: 'Rank', action: 'Edit' }
    const childDeleteItem = {
      id: 'p9',
      concept: 'root',
      field: 'Concept.child',
      action: 'Delete',
      oldValue: 'pending-concept',
    }

    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      removed: [],
      pendingHistory: [],
      updated: ['pending-concept', 'root'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(),
      pendingHistory: [mediaItem, rankItem, childDeleteItem],
      pendingItems: [mediaItem, rankItem],
      parentPendingItems: [childDeleteItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: 'reject', pendingIds: ['p9', 'p1', 'p2'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledTimes(1)
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'reject',
        items: [rankItem, mediaItem, childDeleteItem],
      })
    )
  })

  it('approves all items with the concept add approved first', async () => {
    const addItem = { id: 'p0', concept: 'root', field: 'Concept.child', action: 'Add', newValue: 'pending-concept' }
    const mediaItem = { id: 'p1', concept: 'pending-concept', field: 'Media', action: 'Edit' }
    const rankItem = { id: 'p2', concept: 'pending-concept', field: 'Rank', action: 'Edit' }

    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: [],
      updated: ['root', 'pending-concept'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => ({ name: 'pending-concept', parent: 'root' })),
      pendingHistory: [addItem, mediaItem, rankItem],
      pendingItems: [mediaItem, rankItem, addItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: 'approve', pendingIds: ['p1', 'p2', 'p0'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledTimes(1)
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'approve',
        items: [addItem, mediaItem, rankItem],
      })
    )
  })

  it('rejects only the pending add, leaving the concept\'s other pending items for ONI to purge', async () => {
    const addItem = { id: 'p0', concept: 'root', field: 'Concept.child', action: 'Add', newValue: 'pending-concept' }
    const mediaItem = { id: 'p1', concept: 'pending-concept', field: 'Media', action: 'Edit' }
    const rankItem = { id: 'p2', concept: 'pending-concept', field: 'Rank', action: 'Edit' }

    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: ['pending-concept'],
      updated: ['root'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => null),
      pendingHistory: [addItem, mediaItem, rankItem],
      pendingItems: [mediaItem, rankItem, addItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: 'reject', pendingIds: ['p0', 'p1', 'p2'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledTimes(1)
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'reject',
        items: [addItem],
      })
    )
  })

  it('rejects only the highest add when pending adds are chained, letting ONI purge the branch', async () => {
    const formatAdd = { id: 'p0', concept: 'data file', field: 'Concept.child', action: 'Add', newValue: 'format' }
    const imageAdd = { id: 'p1', concept: 'format', field: 'Concept.child', action: 'Add', newValue: 'image' }
    const imageMedia = { id: 'p2', concept: 'image', field: 'Media', action: 'Add' }

    const removeName = vi.fn()
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: ['format'],
      updated: ['data file'],
    }))

    const staleConcept = { name: 'format', parent: 'data file' }
    const pending = vi.fn(key => {
      if (key === PENDING.DATA.CONCEPT) return [imageAdd, imageMedia]
      if (key === PENDING.DATA.PARENT) return [formatAdd]
      return []
    })

    const wrapper = ({ children }) => (
      <ConfigContext.Provider value={{ apiFns: { apiPayload: vi.fn() } }}>
        <PanelDataContext.Provider value={{ pendingHistory: [], refreshData: vi.fn() }}>
          <SelectedContext.Provider value={{ concepts: { removeName }, updateSelected: vi.fn() }}>
            <TaxonomyContext.Provider
              value={{
                closestConcept: vi.fn(() => ({ name: 'data file' })),
                conceptEditsRefresh: vi.fn(),
                getConcept: vi.fn(() => null),
                isDescendant: vi.fn((root, name) => root === 'format' && name === 'image'),
                loadConcept: vi.fn(),
              }}
            >
              <ConceptModalContext.Provider value={{ withProcessing }}>
                <ConceptContext.Provider value={{ concept: staleConcept, pending, setConcept: vi.fn(async () => {}) }}>
                  {children}
                </ConceptContext.Provider>
              </ConceptModalContext.Provider>
            </TaxonomyContext.Provider>
          </SelectedContext.Provider>
        </PanelDataContext.Provider>
      </ConfigContext.Provider>
    )

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: 'reject', pendingIds: ['p0', 'p1', 'p2'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledTimes(1)
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'reject',
        items: [formatAdd],
      })
    )
    expect(removeName).toHaveBeenCalledWith('image')
  })

  it('rejects a pending add after the child\'s pending parent change is undone first', async () => {
    const addItem = { id: 'add', concept: 'data file', field: 'Concept.child', action: 'Add', newValue: 'spinning' }
    const parentEdit = {
      id: 'parent',
      concept: 'spinning',
      field: 'Concept.parent',
      action: 'Edit',
      oldValue: 'data file',
      newValue: 'behavior',
    }

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: ['spinning'],
      updated: ['data file'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => null),
      parentPendingItems: [addItem],
      pendingHistory: [addItem, parentEdit],
      pendingItems: [],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing: vi.fn(async work => work()),
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: 'reject', pendingIds: ['add'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledTimes(1)
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'reject',
        items: [parentEdit, addItem],
      })
    )
  })

  it('approves a rename together with the older Add Child it names, Add first', async () => {
    const addItem = {
      id: 'add',
      concept: 'object',
      field: 'Concept.child',
      action: 'Add',
      newValue: 'B',
      recordedName: 'A',
      creationTimestamp: '2026-11-26T12:07:00Z',
    }
    const renameItem = {
      id: 'rename',
      concept: 'B',
      field: 'ConceptName',
      action: 'Edit',
      oldValue: 'A',
      newValue: 'B',
      creationTimestamp: '2026-11-26T13:36:00Z',
    }

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: [],
      updated: ['B'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => null),
      parentPendingItems: [addItem],
      pendingHistory: [addItem, renameItem],
      pendingItems: [renameItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing: vi.fn(async work => work()),
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: PENDING.APPROVAL.ACCEPT, pendingIds: ['rename'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: PENDING.APPROVAL.ACCEPT,
        items: [addItem, renameItem],
      })
    )
  })

  it('does not reopen the concept when the batch removes it under the name its rename restores', async () => {
    const renameItem = {
      id: 'p1',
      concept: 'pending-concept',
      field: 'ConceptName',
      action: 'Edit',
      oldValue: 'recorded-name',
      newValue: 'pending-concept',
    }
    const setConcept = vi.fn(async () => {})
    const updateSelected = vi.fn()
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: { 'pending-concept': { name: 'recorded-name', parent: 'root' } },
      pendingHistory: [],
      removed: ['recorded-name'],
      updated: ['recorded-name'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => null),
      pendingItems: [renameItem],
      refreshData: vi.fn(),
      setConcept,
      updateSelected,
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: 'reject', pendingIds: ['p1'] })
    })

    expect(setConcept).not.toHaveBeenCalled()
    expect(updateSelected).toHaveBeenCalled()
  })

  it('approves all items in creation order with a rename present, since ONI applies renames immediately', async () => {
    const renameItem = {
      id: 'p1',
      concept: 'dingo-2',
      field: 'ConceptName',
      action: 'Edit',
      oldValue: 'dingo',
      newValue: 'dingo-2',
    }
    const aliasAddItem = { id: 'p2', concept: 'dingo-2', field: 'ConceptName', action: 'Add', newValue: 'dingo' }
    const mediaItem = { id: 'p3', concept: 'dingo-2', field: 'Media', action: 'Add' }

    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: [],
      updated: ['dingo-2'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => ({ name: 'dingo-2', parent: 'root' })),
      pendingItems: [renameItem, aliasAddItem, mediaItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: 'approve', pendingIds: ['p1', 'p2', 'p3'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledTimes(1)
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'approve',
        items: [renameItem, aliasAddItem, mediaItem],
      })
    )
  })

  it('rejects all items in reverse creation order so dependent changes are undone first', async () => {
    const renameItem = {
      id: 'p1',
      concept: 'dingo-2',
      field: 'ConceptName',
      action: 'Edit',
      oldValue: 'dingo',
      newValue: 'dingo-2',
    }
    const aliasAddItem = { id: 'p2', concept: 'dingo-2', field: 'ConceptName', action: 'Add', newValue: 'dingo' }

    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: [],
      updated: ['dingo-2'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => ({ name: 'dingo-2', parent: 'root' })),
      pendingItems: [renameItem, aliasAddItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: 'reject', pendingIds: ['p1', 'p2'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledTimes(1)
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'reject',
        items: [aliasAddItem, renameItem],
      })
    )
  })

  it('applies the concept under its displayed name when a rename reject restores the old name', async () => {
    const renameItem = {
      id: 'p1',
      concept: 'pending-concept',
      field: 'ConceptName',
      action: 'Edit',
      oldValue: 'old-name',
      newValue: 'pending-concept',
    }
    const restoredConcept = { name: 'old-name', parent: 'root' }

    const setConcept = vi.fn(async () => {})
    const updateSelected = vi.fn()
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async ({ deps }) => {
      deps.updateSelected({ concept: 'old-name' })
      return {
        concepts: { 'pending-concept': restoredConcept },
        pendingHistory: [],
        removed: [],
        updated: ['old-name'],
      }
    })

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(),
      pendingItems: [renameItem],
      refreshData: vi.fn(),
      setConcept,
      updateSelected,
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    let remaining
    await act(async () => {
      remaining = await result.current({ approval: 'reject', pendingIds: ['p1'] })
    })

    expect(setConcept).toHaveBeenCalledWith(restoredConcept, [])
    expect(updateSelected).toHaveBeenCalledWith({ concept: 'old-name' })
    expect(updateSelected).not.toHaveBeenCalledWith({ concept: 'root' })
    expect(remaining).toBe(false)
  })

  it('rejects a pending add without acting on the concept\'s other pending items', async () => {
    const addItem = { id: 'p0', concept: 'root', field: 'Concept.child', action: 'Add', newValue: 'pending-concept' }
    const mediaItem = { id: 'p1', concept: 'pending-concept', field: 'Media', action: 'Edit' }
    const rankItem = { id: 'p2', concept: 'pending-concept', field: 'Rank', action: 'Edit' }

    const updateSelected = vi.fn()
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: ['pending-concept'],
      updated: ['root'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => null),
      pendingHistory: [addItem, mediaItem, rankItem],
      pendingItems: [mediaItem, rankItem, addItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected,
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    let remaining
    await act(async () => {
      remaining = await result.current({ approval: 'reject', pendingIds: ['p0'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledTimes(1)
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'reject',
        items: [addItem],
      })
    )
    expect(updateSelected).toHaveBeenCalledWith({ concept: 'root' })
    expect(remaining).toBe(false)
  })

  it('approving a pending add rejects its pending delete first, then approves the add', async () => {
    const addItem = {
      id: 'add',
      concept: 'root',
      field: 'Concept.child',
      action: 'Add',
      newValue: 'pending-concept',
      creationTimestamp: '2026-11-27T09:56:00Z',
    }
    const deleteItem = {
      id: 'delete',
      concept: 'root',
      field: 'Concept.child',
      action: 'Delete',
      oldValue: 'pending-concept',
      creationTimestamp: '2026-11-27T10:59:00Z',
    }
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: [],
      updated: ['root'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => ({ name: 'pending-concept', parent: 'root' })),
      parentPendingItems: [addItem, deleteItem],
      pendingHistory: [addItem, deleteItem],
      pendingItems: [],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: PENDING.APPROVAL.ACCEPT, pendingIds: ['add'] })
    })

    expect(approvedBatches()).toEqual([
      [PENDING.APPROVAL.REJECT, ['delete']],
      [PENDING.APPROVAL.ACCEPT, ['add']],
    ])
  })

  it('rejecting a pending delete accepts its pending add first, then rejects the delete', async () => {
    const addItem = {
      id: 'add',
      concept: 'root',
      field: 'Concept.child',
      action: 'Add',
      newValue: 'pending-concept',
      creationTimestamp: '2026-11-27T09:56:00Z',
    }
    const deleteItem = {
      id: 'delete',
      concept: 'root',
      field: 'Concept.child',
      action: 'Delete',
      oldValue: 'pending-concept',
      creationTimestamp: '2026-11-27T10:59:00Z',
    }
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: [],
      updated: ['root'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => ({ name: 'pending-concept', parent: 'root' })),
      parentPendingItems: [addItem, deleteItem],
      pendingHistory: [addItem, deleteItem],
      pendingItems: [],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: PENDING.APPROVAL.REJECT, pendingIds: ['delete'] })
    })

    expect(approvedBatches()).toEqual([
      [PENDING.APPROVAL.ACCEPT, ['add']],
      [PENDING.APPROVAL.REJECT, ['delete']],
    ])
  })

  it('reject all accepts the pending add and rejects the delete with the other items', async () => {
    const addItem = {
      id: 'add',
      concept: 'root',
      field: 'Concept.child',
      action: 'Add',
      newValue: 'pending-concept',
      creationTimestamp: '2026-11-27T09:56:00Z',
    }
    const mediaItem = {
      id: 'media',
      concept: 'pending-concept',
      field: 'Media',
      action: 'Edit',
      creationTimestamp: '2026-11-27T09:57:00Z',
    }
    const deleteItem = {
      id: 'delete',
      concept: 'root',
      field: 'Concept.child',
      action: 'Delete',
      oldValue: 'pending-concept',
      creationTimestamp: '2026-11-27T10:59:00Z',
    }
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: [],
      updated: ['root'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => ({ name: 'pending-concept', parent: 'root' })),
      parentPendingItems: [addItem, deleteItem],
      pendingHistory: [addItem, deleteItem, mediaItem],
      pendingItems: [mediaItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: PENDING.APPROVAL.REJECT, pendingIds: ['delete', 'add', 'media'] })
    })

    expect(approvedBatches()).toEqual([
      [PENDING.APPROVAL.ACCEPT, ['add']],
      [PENDING.APPROVAL.REJECT, ['media', 'delete']],
    ])
  })

  it('approve all rejects the pending delete and approves the add with the other items', async () => {
    const addItem = {
      id: 'add',
      concept: 'root',
      field: 'Concept.child',
      action: 'Add',
      newValue: 'pending-concept',
      creationTimestamp: '2026-11-27T09:56:00Z',
    }
    const mediaItem = {
      id: 'media',
      concept: 'pending-concept',
      field: 'Media',
      action: 'Edit',
      creationTimestamp: '2026-11-27T09:57:00Z',
    }
    const deleteItem = {
      id: 'delete',
      concept: 'root',
      field: 'Concept.child',
      action: 'Delete',
      oldValue: 'pending-concept',
      creationTimestamp: '2026-11-27T10:59:00Z',
    }
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: [],
      updated: ['root'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => ({ name: 'pending-concept', parent: 'root' })),
      parentPendingItems: [addItem, deleteItem],
      pendingHistory: [addItem, deleteItem, mediaItem],
      pendingItems: [mediaItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: PENDING.APPROVAL.ACCEPT, pendingIds: ['delete', 'add', 'media'] })
    })

    expect(approvedBatches()).toEqual([
      [PENDING.APPROVAL.REJECT, ['delete']],
      [PENDING.APPROVAL.ACCEPT, ['add', 'media']],
    ])
  })

  it('approving a pending delete still approves its pending add without rejecting anything', async () => {
    const addItem = {
      id: 'add',
      concept: 'root',
      field: 'Concept.child',
      action: 'Add',
      newValue: 'pending-concept',
      creationTimestamp: '2026-11-27T09:56:00Z',
    }
    const deleteItem = {
      id: 'delete',
      concept: 'root',
      field: 'Concept.child',
      action: 'Delete',
      oldValue: 'pending-concept',
      creationTimestamp: '2026-11-27T10:59:00Z',
    }
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: ['pending-concept'],
      updated: ['root'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => null),
      parentPendingItems: [addItem, deleteItem],
      pendingHistory: [addItem, deleteItem],
      pendingItems: [],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: PENDING.APPROVAL.ACCEPT, pendingIds: ['delete'] })
    })

    expect(approvedBatches()).toEqual([[PENDING.APPROVAL.ACCEPT, ['add', 'delete']]])
  })

  it('rejecting a rename rejects the pending delete of the new name first, in the same batch', async () => {
    const renameItem = {
      id: 'rename',
      concept: 'pending-concept',
      field: 'ConceptName',
      action: 'Edit',
      oldValue: 'old-name',
      newValue: 'pending-concept',
      creationTimestamp: '2026-11-27T09:56:00Z',
    }
    const deleteItem = {
      id: 'delete',
      concept: 'root',
      field: 'Concept.child',
      action: 'Delete',
      oldValue: 'pending-concept',
      creationTimestamp: '2026-11-27T10:59:00Z',
    }
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: [],
      updated: ['old-name'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => null),
      parentPendingItems: [deleteItem],
      pendingHistory: [renameItem, deleteItem],
      pendingItems: [renameItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: PENDING.APPROVAL.REJECT, pendingIds: ['rename'] })
    })

    expect(approvedBatches()).toEqual([[PENDING.APPROVAL.REJECT, ['delete', 'rename']]])
  })

  it('reject all of a rename and its pending delete sends the delete once, ahead of the rename', async () => {
    const renameItem = {
      id: 'rename',
      concept: 'pending-concept',
      field: 'ConceptName',
      action: 'Edit',
      oldValue: 'old-name',
      newValue: 'pending-concept',
      creationTimestamp: '2026-11-27T09:56:00Z',
    }
    const deleteItem = {
      id: 'delete',
      concept: 'root',
      field: 'Concept.child',
      action: 'Delete',
      oldValue: 'pending-concept',
      creationTimestamp: '2026-11-27T10:59:00Z',
    }
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: [],
      updated: ['old-name'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => null),
      parentPendingItems: [deleteItem],
      pendingHistory: [renameItem, deleteItem],
      pendingItems: [renameItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: PENDING.APPROVAL.REJECT, pendingIds: ['delete', 'rename'] })
    })

    expect(approvedBatches()).toEqual([[PENDING.APPROVAL.REJECT, ['delete', 'rename']]])
  })

  it('approves a pending add with no side effects on other pending items', async () => {
    const addItem = { id: 'p0', concept: 'root', field: 'Concept.child', action: 'Add', newValue: 'pending-concept' }
    const mediaItem = { id: 'p1', concept: 'pending-concept', field: 'Media', action: 'Edit' }

    const setConcept = vi.fn(async () => {})
    const updateSelected = vi.fn()
    const withProcessing = vi.fn(async work => work())

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [mediaItem],
      removed: [],
      updated: ['root'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => ({ name: 'pending-concept', parent: 'root' })),
      pendingHistory: [addItem, mediaItem],
      pendingItems: [mediaItem, addItem],
      refreshData: vi.fn(),
      setConcept,
      updateSelected,
      withProcessing,
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    let remaining
    await act(async () => {
      remaining = await result.current({ approval: 'approve', pendingIds: ['p0'] })
    })

    expect(processPendingApprovalMock).toHaveBeenCalledTimes(1)
    expect(processPendingApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        approval: 'approve',
        items: [addItem],
      })
    )
    expect(setConcept).not.toHaveBeenCalled()
    expect(updateSelected).not.toHaveBeenCalled()
    expect(remaining).toBe(true)
  })

  it('reassigns related data after approving a rename with reassign extent', async () => {
    const renameItem = {
      id: 'p1',
      concept: 'dingo-2',
      field: 'ConceptName',
      action: 'Edit',
      oldValue: 'dingo',
      newValue: 'dingo-2',
    }
    const counts = [{ title: 'Annotations', value: 2 }]
    const callOrder = []

    relatedDataCountsMock.mockImplementation(async () => counts)
    performReassignmentsMock.mockImplementation(async () => {
      callOrder.push('performReassignments')
    })
    processPendingApprovalMock.mockImplementation(async () => {
      callOrder.push('processPendingApproval')
      return { concepts: {}, pendingHistory: [], removed: [], updated: ['dingo-2'] }
    })

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => ({ name: 'pending-concept', parent: 'root' })),
      pendingItems: [renameItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing: vi.fn(async work => work()),
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: 'approve', pendingIds: ['p1'], nameChangeType: REASSIGN })
    })

    expect(relatedDataCountsMock).toHaveBeenCalledWith(
      expect.objectContaining({ concept: { name: 'dingo-2' }, renamedFrom: 'dingo' })
    )
    expect(performReassignmentsMock).toHaveBeenCalledWith('dingo', 'dingo-2', counts)
    expect(callOrder).toEqual(['processPendingApproval', 'performReassignments'])
  })

  it('does not reassign related data when the rename approval extent is name only', async () => {
    const renameItem = {
      id: 'p1',
      concept: 'dingo-2',
      field: 'ConceptName',
      action: 'Edit',
      oldValue: 'dingo',
      newValue: 'dingo-2',
    }

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: [],
      updated: ['dingo-2'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => ({ name: 'pending-concept', parent: 'root' })),
      pendingItems: [renameItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing: vi.fn(async work => work()),
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: 'approve', pendingIds: ['p1'], nameChangeType: NAME_ONLY })
    })

    expect(performReassignmentsMock).not.toHaveBeenCalled()
    expect(relatedDataCountsMock).not.toHaveBeenCalled()
  })

  it('does not reassign related data when a rename is rejected', async () => {
    const renameItem = {
      id: 'p1',
      concept: 'dingo-2',
      field: 'ConceptName',
      action: 'Edit',
      oldValue: 'dingo',
      newValue: 'dingo-2',
    }

    processPendingApprovalMock.mockImplementation(async () => ({
      concepts: {},
      pendingHistory: [],
      removed: [],
      updated: ['dingo'],
    }))

    const { wrapper } = buildWrapper({
      conceptEditsRefresh: vi.fn(),
      getConcept: vi.fn(() => ({ name: 'pending-concept', parent: 'root' })),
      pendingItems: [renameItem],
      refreshData: vi.fn(),
      setConcept: vi.fn(async () => {}),
      updateSelected: vi.fn(),
      withProcessing: vi.fn(async work => work()),
    })

    const { result } = renderHook(() => useConceptUpdatePending(), { wrapper })

    await act(async () => {
      await result.current({ approval: 'reject', pendingIds: ['p1'], nameChangeType: REASSIGN })
    })

    expect(performReassignmentsMock).not.toHaveBeenCalled()
    expect(relatedDataCountsMock).not.toHaveBeenCalled()
  })
})
