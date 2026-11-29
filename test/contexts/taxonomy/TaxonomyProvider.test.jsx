import { useContext, useEffect } from 'react'
import { act, render, waitFor } from '@testing-library/react'
import { ErrorBoundary } from 'react-error-boundary'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import ConfigContext from '@/contexts/config/ConfigContext'
import TaxonomyProvider from '@/contexts/taxonomy/TaxonomyProvider'
import TaxonomyContext from '@/contexts/taxonomy/TaxonomyContext'
import UserContext from '@/contexts/user/UserContext'

import {
  getConceptByName,
  getConceptChildren as apiChildren,
  getConceptParent as apiParent,
  getConceptPhylogenyDown as apiDescendants,
  getConceptNames as apiConceptNames,
} from '@/lib/api/concept'
import { getMedia } from '@/lib/api/media'
import { getConceptLinkRealizations } from '@/lib/api/realizations'
import { getNames as apiNames, getRanks as apiRanks, getRoot as apiRoot } from '@/lib/api/taxonomy'
import { LOADING } from '@/lib/constants/loading.js'
import { sleep } from '@/lib/utils'

const cloneItems = items => items.map(item => ({ ...item }))

const cloneConcept = concept => {
  const cloned = {
    ...concept,
    alternateNames: [...concept.alternateNames],
    media: cloneItems(concept.media || []),
    realizations: cloneItems(concept.realizations || []),
    references: [...(concept.references || [])],
    templates: [...(concept.templates || [])],
  }

  if (concept.children !== undefined) {
    cloned.children = [...concept.children]
  }

  if (concept.aliases) {
    cloned.aliases = cloneItems(concept.aliases)
  }

  return cloned
}

let fixtureIdSequence = 0
const nextFixtureId = () => {
  fixtureIdSequence += 1
  return fixtureIdSequence
}

const createConceptRecord = ({ alternateNames = [], children, name, parent }) => {
  const concept = {
    alternateNames,
    id: nextFixtureId(),
    media: [],
    name,
    parent,
    primaryNameId: nextFixtureId(),
    realizations: [],
    references: [],
    templates: [],
  }

  if (children !== undefined) {
    concept.children = children
  }

  return concept
}

const createStore = () => ({
  children: {
    root: ['new-parent', 'old-parent'],
    'new-parent': [],
    'old-parent': ['moving-child'],
    'moving-child': ['grandchild'],
    grandchild: [],
  },
  concepts: {
    root: createConceptRecord({ name: 'root', parent: undefined }),
    'new-parent': createConceptRecord({
      alternateNames: ['new-parent-alias'],
      name: 'new-parent',
      parent: 'root',
    }),
    'old-parent': createConceptRecord({
      alternateNames: ['old-parent-alias'],
      name: 'old-parent',
      parent: 'root',
    }),
    'moving-child': createConceptRecord({
      alternateNames: ['moving-child-alias'],
      name: 'moving-child',
      parent: 'old-parent',
    }),
    grandchild: createConceptRecord({
      alternateNames: ['grandchild-alias'],
      name: 'grandchild',
      parent: 'moving-child',
    }),
  },
  ranks: [],
})

const addStoreConcept = (store, { alternateNames = [], children, name, parent }) => {
  store.concepts[name] = createConceptRecord({ alternateNames, children, name, parent })
  store.children[name] = children || []
}

const createAliases = (store, conceptName) => {
  const concept = store.concepts[conceptName]
  const alternates = concept.alternateNames.map(name => ({ author: '', name, nameType: 'Common' }))
  return [{ author: '', id: concept.primaryNameId, name: conceptName, nameType: 'primary' }, ...alternates]
}

const sortNames = store =>
  Object.values(store.concepts)
    .flatMap(concept => [concept.name, ...concept.alternateNames])
    .sort((a, b) => a.localeCompare(b))

const createApiFns = store => ({
  apiPayload: vi.fn(async (fn, value) => {
    if (fn === apiRoot) {
      return { name: 'root' }
    } else if (fn === apiNames) {
      return sortNames(store)
    } else if (fn === apiRanks) {
      return [...store.ranks]
    } else if (fn === getConceptByName) {
      return cloneConcept(store.concepts[value])
    } else if (fn === apiChildren) {
      return (store.children[value] || []).map(childName => cloneConcept(store.concepts[childName]))
    } else if (fn === apiParent) {
      return { name: store.concepts[value].parent }
    } else if (fn === apiDescendants) {
      const buildPhylogeny = name => {
        const alternativeNames = store.concepts[name]?.alternateNames || []
        return {
          name,
          ...(alternativeNames.length > 0 && { alternativeNames }),
          children: (store.children[name] || []).map(buildPhylogeny),
        }
      }
      return buildPhylogeny(value)
    } else if (fn === apiConceptNames) {
      return createAliases(store, value)
    } else if (fn === getMedia) {
      return cloneItems(store.concepts[value]?.media || [])
    } else if (fn === getConceptLinkRealizations) {
      return cloneItems(store.concepts[value]?.realizations || [])
    }

    throw new Error(`Unexpected api payload function: ${fn?.name || 'unknown'}`)
  }),
})

const withRaw = apiFns => ({
  ...apiFns,
  apiRaw: vi.fn(async (fn, value) => ({ payload: await apiFns.apiPayload(fn, value) })),
})

const TaxonomyProbe = ({ onChange }) => {
  const value = useContext(TaxonomyContext)

  useEffect(() => {
    onChange(value)
  }, [onChange, value])

  return null
}

const renderTaxonomy = async ({ isKbDebug = false } = {}) => {
  const store = createStore()
  const apiFns = withRaw(createApiFns(store))
  const errors = []
  let latestContext

  render(
    <ErrorBoundary fallbackRender={() => null} onError={error => errors.push(error)}>
      <UserContext.Provider value={{ user: { role: 'Admin' } }}>
        <ConfigContext.Provider value={{ apiFns, IS_KB_DEBUG: isKbDebug }}>
          <TaxonomyProvider>
            <TaxonomyProbe
              onChange={value => {
                latestContext = value
              }}
            />
          </TaxonomyProvider>
        </ConfigContext.Provider>
      </UserContext.Provider>
    </ErrorBoundary>
  )

  await waitFor(() => {
    expect(latestContext).toBeDefined()
    expect(latestContext.taxonomy).not.toBeNull()
  })

  return {
    apiFns,
    errors,
    getContext: () => latestContext,
    store,
  }
}

const apiCallsFor = (apiPayload, fn) => apiPayload.mock.calls.filter(([calledFn]) => calledFn === fn)

describe('TaxonomyProvider startup loading', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('sends timeout errors to the boundary when initial taxonomy loading hangs', async () => {
    const errors = []
    const apiFns = {
      apiPayload: vi.fn(() => new Promise(() => {})),
    }
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    try {
      render(
        <ErrorBoundary fallbackRender={() => null} onError={error => errors.push(error)}>
          <UserContext.Provider value={{ user: { role: 'Admin' } }}>
            <ConfigContext.Provider value={{ apiFns }}>
              <TaxonomyProvider>
                <div data-testid='taxonomy-ready'>ready</div>
              </TaxonomyProvider>
            </ConfigContext.Provider>
          </UserContext.Provider>
        </ErrorBoundary>
      )

      await act(async () => {
        await vi.advanceTimersByTimeAsync(LOADING.STARTUP.TAXONOMY_TIMEOUT_MS + 1)
        await vi.runAllTimersAsync()
        await Promise.resolve()
      })
      expect(errors).toHaveLength(1)
      expect(errors[0]).toMatchObject({ title: 'Taxonomy Load Timeout' })
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('TaxonomyProvider conceptEditsRefresh', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('returns the current taxonomy without extra API work when fresh and stale concepts are identical', async () => {
    const { apiFns, errors, getContext } = await renderTaxonomy()
    const staleConcept = getContext().getConcept('moving-child')
    const priorTaxonomy = getContext().taxonomy

    apiFns.apiPayload.mockClear()

    let refreshResult
    await act(async () => {
      refreshResult = await getContext().conceptEditsRefresh(staleConcept, staleConcept)
    })

    expect(refreshResult.concept).toBe(staleConcept)
    expect(refreshResult.taxonomy).toBe(priorTaxonomy)
    expect(getContext().taxonomy).toBe(priorTaxonomy)
    expect(apiFns.apiPayload).not.toHaveBeenCalled()
    expect(errors).toEqual([])
  })

  it('updates only the edited concept for non-structural changes and preserves unrelated references', async () => {
    const { errors, getContext } = await renderTaxonomy()
    const staleConcept = getContext().getConcept('moving-child')
    const oldParent = getContext().getConcept('old-parent')
    const newParent = getContext().getConcept('new-parent')
    const priorNames = getContext().taxonomy.names

    const freshConcept = {
      ...cloneConcept(staleConcept),
      media: [{ isPrimary: true, mediaType: 'IMAGE', url: 'https://example.test/moving-child.jpg' }],
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshConcept, staleConcept)
    })

    expect(getContext().taxonomy.conceptMap['moving-child']).toBe(freshConcept)
    expect(getContext().taxonomy.conceptMap['old-parent']).toBe(oldParent)
    expect(getContext().taxonomy.conceptMap['new-parent']).toBe(newParent)
    expect(getContext().taxonomy.names).toBe(priorNames)
    expect(errors).toEqual([])
  })

  it('updates alias mappings and names for alias-only edits', async () => {
    const { errors, getContext } = await renderTaxonomy()
    const staleConcept = getContext().getConcept('moving-child')
    const priorNames = getContext().taxonomy.names
    const freshConcept = {
      ...cloneConcept(staleConcept),
      alternateNames: ['renamed-moving-child-alias'],
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshConcept, staleConcept)
    })

    expect(getContext().getConcept('moving-child-alias')).toBeNull()
    expect(getContext().getConcept('renamed-moving-child-alias')).toBe(freshConcept)
    expect(getContext().getNames()).toContain('renamed-moving-child-alias')
    expect(getContext().getNames()).not.toContain('moving-child-alias')
    expect(getContext().taxonomy.names).not.toBe(priorNames)
    expect(errors).toEqual([])
  })

  it('fetches and inserts new child concepts during child additions', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()
    addStoreConcept(store, {
      alternateNames: ['fetched-child-alias'],
      children: [],
      name: 'fetched-child',
      parent: 'old-parent',
    })
    const staleConcept = getContext().getConcept('old-parent')
    const freshConcept = {
      ...cloneConcept(staleConcept),
      children: ['fetched-child', 'moving-child'],
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshConcept, staleConcept)
    })

    expect(getContext().getConcept('fetched-child').parent).toBe('old-parent')
    expect(getContext().getConcept('fetched-child-alias')).toBe(getContext().getConcept('fetched-child'))
    expect(getContext().getNames()).toContain('fetched-child')
    expect(getContext().getNames()).toContain('fetched-child-alias')
    expect(
      apiCallsFor(apiFns.apiPayload, getConceptByName).filter(([, conceptName]) => conceptName === 'fetched-child')
    ).toHaveLength(1)
    expect(errors).toEqual([])
  })

  it('inserts a created child from its create payload and reads its names once', async () => {
    const { apiFns, errors, getContext } = await renderTaxonomy()
    const apiPayloadImpl = apiFns.apiPayload.getMockImplementation()
    apiFns.apiPayload.mockImplementation(async (fn, value) => {
      if (fn === apiConceptNames && value === 'created-child') {
        return [{ id: 77, name: 'created-child', nameType: 'primary' }]
      }
      return apiPayloadImpl(fn, value)
    })
    const staleConcept = getContext().getConcept('old-parent')
    const freshConcept = {
      ...cloneConcept(staleConcept),
      children: ['created-child', 'moving-child'],
    }
    const createdChildPayloads = {
      'created-child': {
        alternateNames: [],
        aphiaId: null,
        author: 'me',
        id: 42,
        media: [],
        name: 'created-child',
        rank: null,
        references: [],
      },
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshConcept, staleConcept, createdChildPayloads)
    })

    const createdChild = getContext().getConcept('created-child')
    expect(createdChild.id).toBe(42)
    expect(createdChild.parent).toBe('old-parent')
    expect(createdChild.children).toEqual([])
    expect(createdChild.aliases).toEqual([])
    expect(createdChild.primaryNameId).toBe(77)
    expect(getContext().isConceptLoaded('created-child')).toBe(true)
    expect(
      apiCallsFor(apiFns.apiPayload, getConceptByName).filter(([, conceptName]) => conceptName === 'created-child')
    ).toHaveLength(0)
    expect(
      apiCallsFor(apiFns.apiPayload, apiConceptNames).filter(([, conceptName]) => conceptName === 'created-child')
    ).toHaveLength(1)
    expect(errors).toEqual([])
  })

  it('sorts edited concept children case insensitively before committing them', async () => {
    const { errors, getContext, store } = await renderTaxonomy()
    addStoreConcept(store, { name: 'alpha', parent: 'old-parent' })
    addStoreConcept(store, { name: 'Beta', parent: 'old-parent' })
    addStoreConcept(store, { name: 'zebra', parent: 'old-parent' })
    const staleConcept = getContext().getConcept('old-parent')
    const freshConcept = {
      ...cloneConcept(staleConcept),
      children: ['zebra', 'Beta', 'moving-child', 'alpha'],
    }

    let result
    await act(async () => {
      result = await getContext().conceptEditsRefresh(freshConcept, staleConcept)
    })

    expect(result.concept.children).toEqual(['alpha', 'Beta', 'moving-child', 'zebra'])
    expect(getContext().getConcept('old-parent').children).toEqual([
      'alpha',
      'Beta',
      'moving-child',
      'zebra',
    ])
    expect(errors).toEqual([])
  })

  it('removes child concepts and their aliases from taxonomy names and maps', async () => {
    const { errors, getContext } = await renderTaxonomy()
    const staleConcept = getContext().getConcept('old-parent')
    const freshConcept = {
      ...cloneConcept(staleConcept),
      children: [],
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshConcept, staleConcept)
    })

    expect(getContext().getConcept('old-parent').children).toEqual([])
    expect(getContext().getConcept('moving-child')).toBeNull()
    expect(getContext().getConcept('moving-child-alias')).toBeNull()
    expect(getContext().getNames()).not.toContain('moving-child')
    expect(getContext().getNames()).not.toContain('moving-child-alias')
    expect(errors).toEqual([])
  })

  it('reuses an already-updated child object when a stale parent refresh arrives later', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()
    const staleChild = getContext().getConcept('moving-child')
    const staleNewParent = getContext().getConcept('new-parent')

    const freshChild = {
      ...cloneConcept(staleChild),
      parent: 'new-parent',
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshChild, staleChild)
    })

    store.concepts['moving-child'].parent = 'new-parent'
    store.children['old-parent'] = []
    store.children['new-parent'] = ['moving-child']

    const movedChild = getContext().getConcept('moving-child')

    apiFns.apiPayload.mockClear()

    const staleParentSnapshot = cloneConcept(staleNewParent)
    const freshParent = {
      ...cloneConcept(staleNewParent),
      children: ['moving-child'],
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshParent, staleParentSnapshot)
    })

    expect(getContext().getConcept('moving-child')).toBe(movedChild)
    expect(getContext().getConcept('new-parent').children).toEqual(['moving-child'])
    expect(apiCallsFor(apiFns.apiPayload, getConceptByName)).toHaveLength(0)
    expect(errors).toEqual([])
  })

  it('updates parent child lists and names for rename-only edits', async () => {
    const { errors, getContext } = await renderTaxonomy()
    const staleConcept = getContext().getConcept('moving-child')
    const freshConcept = {
      ...cloneConcept(staleConcept),
      name: 'renamed-child',
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshConcept, staleConcept)
    })

    expect(getContext().getConcept('moving-child')).toBeNull()
    expect(getContext().getConcept('renamed-child')).toBe(freshConcept)
    expect(getContext().getConcept('old-parent').children).toEqual(['renamed-child'])
    expect(getContext().getConcept('moving-child-alias')).toBe(freshConcept)
    expect(getContext().getNames()).toContain('renamed-child')
    expect(getContext().getNames()).not.toContain('moving-child')
    expect(errors).toEqual([])
  })

  it('resolves primary names against the latest taxonomy during an async edit', async () => {
    const { errors, getContext } = await renderTaxonomy()
    const staleConcept = getContext().getConcept('moving-child')
    const staleGetPrimaryName = getContext().getConceptPrimaryName
    const freshConcept = {
      ...cloneConcept(staleConcept),
      name: 'renamed-child',
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshConcept, staleConcept)
    })

    expect(staleGetPrimaryName('moving-child-alias')).toBe('renamed-child')
    expect(staleGetPrimaryName('renamed-child')).toBe('renamed-child')
    expect(errors).toEqual([])
  })

  it('repoints loaded children to the new name on rename-only edits', async () => {
    const { errors, getContext } = await renderTaxonomy({ isKbDebug: true })
    const staleConcept = getContext().getConcept('old-parent')
    const freshConcept = {
      ...cloneConcept(staleConcept),
      name: 'renamed-parent',
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshConcept, staleConcept)
    })

    expect(getContext().getConcept('moving-child').parent).toBe('renamed-parent')
    expect(getContext().taxonomy.conceptMap['old-parent']).toBeUndefined()
    expect(errors).toEqual([])
  })

  it('moves concepts between parents for reparent-only edits', async () => {
    const { errors, getContext } = await renderTaxonomy()
    const priorNames = getContext().taxonomy.names
    const staleConcept = getContext().getConcept('moving-child')
    const freshConcept = {
      ...cloneConcept(staleConcept),
      parent: 'new-parent',
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshConcept, staleConcept)
    })

    expect(getContext().getConcept('moving-child')).toBe(freshConcept)
    expect(getContext().getConcept('old-parent').children).toEqual([])
    expect(getContext().getConcept('new-parent').children).toEqual(['moving-child'])
    expect(getContext().taxonomy.names).toBe(priorNames)
    expect(errors).toEqual([])
  })

  it('moves a concept to a new parent with no previously loaded children', async () => {
    const { errors, getContext } = await renderTaxonomy()
    const staleConcept = getContext().getConcept('new-parent')
    const freshConcept = {
      ...cloneConcept(staleConcept),
      parent: 'moving-child',
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshConcept, staleConcept)
    })

    expect(getContext().getConcept('new-parent')).toBe(freshConcept)
    expect(getContext().getConcept('root').children).toEqual(['old-parent'])
    expect(getContext().getConcept('moving-child').children).toEqual(['grandchild', 'new-parent'])
    expect(errors).toEqual([])
  })

  it('moves a concept to a parent not present in the taxonomy', async () => {
    const { errors, getContext, store } = await renderTaxonomy({ isKbDebug: true })

    addStoreConcept(store, { name: 'unloaded-parent', parent: 'moving-child' })
    store.children['moving-child'] = ['grandchild', 'unloaded-parent']

    const staleConcept = getContext().getConcept('new-parent')
    const freshConcept = {
      ...cloneConcept(staleConcept),
      parent: 'unloaded-parent',
    }

    await act(async () => {
      await getContext().conceptEditsRefresh(freshConcept, staleConcept)
    })

    expect(getContext().getConcept('new-parent')).toBe(freshConcept)
    expect(getContext().getConcept('unloaded-parent').children).toEqual(['new-parent'])
    expect(getContext().getConcept('unloaded-parent').parent).toBe('moving-child')
    expect(getContext().getConcept('moving-child').children).toEqual(['grandchild', 'unloaded-parent'])
    expect(getContext().getConcept('root').children).toEqual(['old-parent'])
    expect(errors).toEqual([])
  })

  it('keeps taxonomy integrity when a concept is renamed and reparented together', async () => {
    const { errors, getContext, store } = await renderTaxonomy()
    const staleConcept = getContext().getConcept('moving-child')

    const freshConcept = {
      ...cloneConcept(staleConcept),
      name: 'renamed-child',
      parent: 'new-parent',
    }

    store.concepts['renamed-child'] = {
      ...cloneConcept(store.concepts['moving-child']),
      name: 'renamed-child',
      parent: 'new-parent',
    }
    delete store.concepts['moving-child']
    store.children['old-parent'] = []
    store.children['new-parent'] = ['renamed-child']

    await act(async () => {
      await getContext().conceptEditsRefresh(freshConcept, staleConcept)
    })

    expect(getContext().getConcept('renamed-child')).toBe(freshConcept)
    expect(getContext().taxonomy.conceptMap['moving-child']).toBeUndefined()
    expect(getContext().getConcept('old-parent').children).toEqual([])
    expect(getContext().getConcept('new-parent').children).toEqual(['renamed-child'])
    expect(getContext().taxonomy.aliasMap['moving-child-alias']).toBe(freshConcept)
    expect(getContext().taxonomy.names).toContain('renamed-child')
    expect(getContext().taxonomy.names).not.toContain('moving-child')
    expect(errors).toEqual([])
  })

  it('returns the committed concept and taxonomy when integrity rejects a speculative refresh', async () => {
    const { errors, getContext } = await renderTaxonomy({ isKbDebug: true })
    const priorTaxonomy = getContext().taxonomy
    const staleConcept = getContext().getConcept('old-parent')
    const invalidFreshConcept = {
      ...cloneConcept(staleConcept),
      children: ['moving-child', 'moving-child'],
    }

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    let refreshResult
    try {
      await act(async () => {
        refreshResult = await getContext().conceptEditsRefresh(invalidFreshConcept, staleConcept)
      })
    } finally {
      consoleErrorSpy.mockRestore()
    }

    expect(refreshResult.taxonomy).toBe(priorTaxonomy)
    expect(refreshResult.concept).toBe(staleConcept)
    expect(getContext().taxonomy).toBe(priorTaxonomy)
    expect(errors).toHaveLength(1)
    expect(errors[0].message).toMatch(/duplicate child reference "moving-child"/)
  })
})

describe('TaxonomyProvider loadConcept', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('stores the primary name id on the root concept from the root load', async () => {
    const { getContext, store } = await renderTaxonomy()

    expect(getContext().getConcept('root').primaryNameId).toBe(store.concepts.root.primaryNameId)
  })

  it('loads aliases and descendants for an unloaded concept, then short-circuits once loaded', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()
    expect(getContext().isConceptLoaded('old-parent')).toBeFalsy()
    expect(getContext().getConcept('grandchild')).toBeNull()

    let loadedConcept
    await act(async () => {
      loadedConcept = await getContext().loadConcept('old-parent')
    })

    expect(loadedConcept).toBe(getContext().getConcept('old-parent'))
    expect(getContext().isConceptLoaded('old-parent')).toBe(true)
    expect(
      getContext()
        .getConcept('old-parent')
        .aliases.map(alias => alias.name)
    ).toEqual(['old-parent-alias'])
    expect(getContext().getConcept('old-parent').primaryNameId).toBe(store.concepts['old-parent'].primaryNameId)
    expect(getContext().getConcept('moving-child').children).toEqual(['grandchild'])
    expect(getContext().getConcept('grandchild').parent).toBe('moving-child')

    apiFns.apiPayload.mockClear()

    let loadedAgain
    await act(async () => {
      loadedAgain = await getContext().loadConcept('old-parent')
    })

    expect(loadedAgain).toBe(loadedConcept)
    expect(apiFns.apiPayload).not.toHaveBeenCalled()
    expect(errors).toEqual([])
  })

  it('rethrows generic load failures instead of swallowing them', async () => {
    const { apiFns, errors, getContext } = await renderTaxonomy()
    const loadError = new Error('failed to load old-parent')

    const apiPayloadImpl = apiFns.apiPayload.getMockImplementation()
    apiFns.apiPayload.mockImplementation(async (fn, value) => {
      if (fn === apiConceptNames && value === 'old-parent') {
        throw loadError
      }

      return apiPayloadImpl(fn, value)
    })

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      await act(async () => {
        await expect(getContext().loadConcept('old-parent')).rejects.toBe(loadError)
      })

      await waitFor(() => {
        expect(errors).toContain(loadError)
      })
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('TaxonomyProvider loadConceptDescendants', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('merges phylogeny structure stubs and fills media asynchronously for tree icons', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()

    store.concepts.grandchild.media = [{ url: 'https://example.test/g.jpg', mimeType: 'image/jpeg' }]
    store.concepts['old-parent'].media = [
      { url: 'https://example.test/a.jpg', mimeType: 'image/jpeg' },
      { url: 'https://example.test/b.jpg', mimeType: 'image/jpeg' },
    ]

    expect(getContext().getConcept('grandchild')).toBeNull()

    // Drop media from already look-ahead-loaded nodes so the fill treats them as unset.
    const priorOldParent = getContext().getConcept('old-parent')
    if (priorOldParent) {
      delete priorOldParent.media
    }

    apiFns.apiPayload.mockClear()

    let returnedTaxonomy
    await act(async () => {
      returnedTaxonomy = await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })

    expect(returnedTaxonomy.conceptMap['moving-child'].children).toEqual(['grandchild'])
    expect(getContext().getConcept('moving-child').children).toEqual(['grandchild'])
    expect(getContext().getConcept('grandchild').parent).toBe('moving-child')
    expect(getContext().getConcept('grandchild').children).toEqual([])
    expect(getContext().getConcept('grandchild').alternateNames).toEqual(['grandchild-alias'])
    expect(getContext().taxonomy.aliasMap['grandchild-alias']).toBe(getContext().getConcept('grandchild'))
    expect(getContext().isConceptLoaded('grandchild')).toBe(false)
    expect(getContext().getConcept('grandchild').aliases).toBeUndefined()

    await waitFor(() => {
      expect(getContext().getConcept('grandchild').media).toHaveLength(1)
      expect(getContext().getConcept('old-parent').media).toHaveLength(2)
    })
    expect(
      apiCallsFor(apiFns.apiPayload, getMedia)
        .map(([, name]) => name)
        .sort()
    ).toEqual(['grandchild', 'old-parent'].sort())

    apiFns.apiPayload.mockClear()
    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })
    expect(apiCallsFor(apiFns.apiPayload, apiDescendants)).toHaveLength(1)
    expect(apiCallsFor(apiFns.apiPayload, apiChildren)).toHaveLength(0)
    expect(apiCallsFor(apiFns.apiPayload, getMedia)).toHaveLength(0)
    expect(errors).toEqual([])
  })

  it('sorts phylogeny child arrays case insensitively', async () => {
    const { errors, getContext, store } = await renderTaxonomy()

    addStoreConcept(store, { name: 'alpha', parent: 'old-parent' })
    addStoreConcept(store, { name: 'Beta', parent: 'old-parent' })
    addStoreConcept(store, { name: 'zebra', parent: 'old-parent' })
    store.children['old-parent'] = ['zebra', 'moving-child', 'Beta', 'alpha']

    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })

    expect(getContext().getConcept('old-parent').children).toEqual([
      'alpha',
      'Beta',
      'moving-child',
      'zebra',
    ])
    expect(errors).toEqual([])
  })

  it('fetches media breadth-first: children before grandchildren', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()

    addStoreConcept(store, { name: 'sibling', children: [], parent: 'old-parent' })
    store.children['old-parent'] = ['moving-child', 'sibling']

    apiFns.apiPayload.mockClear()
    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })

    await waitFor(() => {
      expect(getContext().getConcept('grandchild').media).toBeDefined()
      expect(getContext().getConcept('sibling').media).toBeDefined()
    })

    const fetchedNames = apiCallsFor(apiFns.apiPayload, getMedia).map(([, name]) => name)
    expect(fetchedNames.indexOf('sibling')).toBeLessThan(fetchedNames.indexOf('grandchild'))
    expect(errors).toEqual([])
  })

  it('retries a failed media fetch and then fills media', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()

    store.concepts.grandchild.media = [{ url: 'https://example.test/g.jpg', mimeType: 'image/jpeg' }]

    let grandchildMediaAttempts = 0
    const apiPayloadImpl = apiFns.apiPayload.getMockImplementation()
    apiFns.apiPayload.mockImplementation(async (fn, value, ignoreError) => {
      if (fn === getMedia && value === 'grandchild') {
        grandchildMediaAttempts += 1
        if (grandchildMediaAttempts === 1) {
          return undefined
        }
      }
      return apiPayloadImpl(fn, value, ignoreError)
    })

    let returnedTaxonomy
    await act(async () => {
      returnedTaxonomy = await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })

    expect(returnedTaxonomy.conceptMap.grandchild).toBeDefined()
    await waitFor(() => {
      expect(getContext().getConcept('grandchild').media).toHaveLength(1)
    })
    expect(grandchildMediaAttempts).toBe(2)
    expect(errors).toEqual([])
  })

  it('leaves media unset without surfacing an error when media fetches keep failing', async () => {
    const { apiFns, errors, getContext } = await renderTaxonomy()

    const apiPayloadImpl = apiFns.apiPayload.getMockImplementation()
    apiFns.apiPayload.mockImplementation(async (fn, value, ignoreError) => {
      if (fn === getMedia) {
        return undefined
      }
      return apiPayloadImpl(fn, value, ignoreError)
    })

    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })

    await waitFor(() => {
      const grandchildCalls = apiCallsFor(apiFns.apiPayload, getMedia).filter(([, name]) => name === 'grandchild')
      expect(grandchildCalls).toHaveLength(2)
    })
    expect(getContext().getConcept('grandchild').media).toBeUndefined()
    expect(errors).toEqual([])
  })

  it('merges background media onto taxonomy committed by an interim update', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()

    store.concepts.grandchild.media = [{ url: 'https://example.test/g.jpg', mimeType: 'image/jpeg' }]

    let releaseMedia
    const mediaGate = new Promise(resolve => {
      releaseMedia = resolve
    })
    const apiPayloadImpl = apiFns.apiPayload.getMockImplementation()
    apiFns.apiPayload.mockImplementation(async (fn, value, ignoreError) => {
      if (fn === getMedia) {
        await mediaGate
      }
      return apiPayloadImpl(fn, value, ignoreError)
    })

    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })
    expect(getContext().getConcept('grandchild').media).toBeUndefined()

    // Interim commit while the media fill is gated, e.g. from a concept switch.
    act(() => {
      getContext().removeConcept('new-parent')
    })
    expect(getContext().getConcept('new-parent')).toBeNull()

    await act(async () => {
      releaseMedia()
    })
    await waitFor(() => {
      expect(getContext().getConcept('grandchild').media).toHaveLength(1)
    })

    expect(getContext().getConcept('new-parent')).toBeNull()
    expect(errors).toEqual([])
  })

  it('keeps phylogeny structure when a concept load races the descendants commit', async () => {
    const { errors, getContext } = await renderTaxonomy()

    // old-parent is structure-only after startup look-ahead, so the selection-triggered
    //  loadConcept does real work and used to clobber the descendants merge on commit.
    await act(async () => {
      await Promise.all([
        getContext().loadConceptDescendants(getContext().getConcept('old-parent')),
        getContext().loadConcept('old-parent'),
      ])
    })

    expect(getContext().getConcept('grandchild').children).toEqual([])
    expect(getContext().getConcept('moving-child').children).toEqual(['grandchild'])
    expect(getContext().getConcept('old-parent').aliases).toBeDefined()
    expect(errors).toEqual([])
  })

  it('hydrates a structure stub on loadConcept without losing phylogeny children', async () => {
    const { errors, getContext } = await renderTaxonomy()

    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })

    expect(getContext().isConceptLoaded('moving-child')).toBe(false)

    let loaded
    await act(async () => {
      loaded = await getContext().loadConcept('moving-child')
    })

    expect(loaded).toBe(getContext().getConcept('moving-child'))
    expect(getContext().isConceptLoaded('moving-child')).toBe(true)
    expect(getContext().getConcept('moving-child').children).toEqual(['grandchild'])
    expect(
      getContext()
        .getConcept('moving-child')
        .aliases.map(alias => alias.name)
    ).toEqual(['moving-child-alias'])
    expect(getContext().getConcept('grandchild').children).toEqual([])
    expect(errors).toEqual([])
  })
})

describe('TaxonomyProvider descendant media fill', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  const addLeafDescendants = (store, names) => {
    names.forEach(name => addStoreConcept(store, { children: [], name, parent: 'old-parent' }))
    store.children['old-parent'] = [...store.children['old-parent'], ...names]
  }

  const gateMedia = apiFns => {
    let releaseMedia
    const mediaGate = new Promise(resolve => {
      releaseMedia = resolve
    })
    const apiPayloadImpl = apiFns.apiPayload.getMockImplementation()
    apiFns.apiPayload.mockImplementation(async (fn, value, ignoreError) => {
      if (fn === getMedia) {
        await mediaGate
      }
      return apiPayloadImpl(fn, value, ignoreError)
    })
    return releaseMedia
  }

  const LEAF_NAMES = ['leaf-1', 'leaf-2', 'leaf-3', 'leaf-4', 'leaf-5', 'leaf-6', 'leaf-7', 'leaf-8']

  const fetchedLeafNames = apiFns =>
    apiCallsFor(apiFns.apiPayload, getMedia)
      .map(([, name]) => name)
      .filter(name => name.startsWith('leaf-'))

  it('stops not-yet-started media fetches for cancelled descendant names', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()

    const leafNames = ['leaf-1', 'leaf-2', 'leaf-3', 'leaf-4', 'leaf-5', 'leaf-6', 'leaf-7', 'leaf-8']
    addLeafDescendants(store, leafNames)
    const releaseMedia = gateMedia(apiFns)

    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })

    // Batch 1 (leaf-1..6) is in flight behind the gate; leaf-7/leaf-8 are still queued.
    getContext().cancelDescendantMedia(['leaf-7', 'leaf-8'])
    await act(async () => {
      releaseMedia()
    })

    await waitFor(() => {
      expect(getContext().getConcept('leaf-1').media).toBeDefined()
    })

    const fetchedNames = apiCallsFor(apiFns.apiPayload, getMedia).map(([, name]) => name)
    expect(fetchedNames).not.toContain('leaf-7')
    expect(fetchedNames).not.toContain('leaf-8')
    expect(getContext().getConcept('leaf-7').media).toBeUndefined()
    expect(getContext().getConcept('leaf-8').media).toBeUndefined()
    expect(errors).toEqual([])
  })

  it('heals media for structure-stub children on loadConceptChildren', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()

    const leafNames = ['leaf-1', 'leaf-2', 'leaf-3', 'leaf-4', 'leaf-5', 'leaf-6', 'leaf-7', 'leaf-8']
    addLeafDescendants(store, leafNames)
    const cancelledNames = leafNames.slice(6)
    const releaseMedia = gateMedia(apiFns)

    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })

    getContext().cancelDescendantMedia(cancelledNames)
    await act(async () => {
      releaseMedia()
    })
    await waitFor(() => {
      expect(getContext().getConcept('leaf-1').media).toBeDefined()
    })
    cancelledNames.forEach(name => {
      expect(getContext().getConcept(name).media).toBeUndefined()
    })

    apiFns.apiPayload.mockClear()
    await act(async () => {
      await getContext().loadConceptChildren('old-parent')
    })

    await waitFor(() => {
      cancelledNames.forEach(name => {
        expect(getContext().getConcept(name).media).toBeDefined()
      })
    })
    const fetchedNames = apiCallsFor(apiFns.apiPayload, getMedia).map(([, name]) => name)
    expect(fetchedNames.sort()).toEqual([...cancelledNames].sort())
    expect(errors).toEqual([])
  })

  it('holds the next media batch while suspended and resumes it on demand', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()
    addLeafDescendants(store, LEAF_NAMES)
    const releaseMedia = gateMedia(apiFns)

    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })
    await waitFor(() => {
      expect(fetchedLeafNames(apiFns)).toHaveLength(6)
    })

    getContext().setMediaSuspended(true)
    await act(async () => {
      releaseMedia()
      await sleep(20)
    })
    expect(fetchedLeafNames(apiFns)).toEqual(LEAF_NAMES.slice(0, 6))

    await act(async () => {
      getContext().setMediaSuspended(false)
    })
    await waitFor(() => {
      expect(getContext().getConcept('leaf-8').media).toBeDefined()
    })
    expect(fetchedLeafNames(apiFns)).toEqual(LEAF_NAMES)
    expect(errors).toEqual([])
  })

  it('does not start media fetches for a fill that begins while suspended', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()
    addLeafDescendants(store, LEAF_NAMES.slice(0, 2))

    getContext().setMediaSuspended(true)
    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
      await sleep(20)
    })
    expect(fetchedLeafNames(apiFns)).toEqual([])

    await act(async () => {
      getContext().setMediaSuspended(false)
    })
    await waitFor(() => {
      expect(getContext().getConcept('leaf-2').media).toBeDefined()
    })
    expect(fetchedLeafNames(apiFns)).toEqual(LEAF_NAMES.slice(0, 2))
    expect(errors).toEqual([])
  })

  it('skips names cancelled while suspended once the fill resumes', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()
    addLeafDescendants(store, LEAF_NAMES)
    const releaseMedia = gateMedia(apiFns)

    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })
    await waitFor(() => {
      expect(fetchedLeafNames(apiFns)).toHaveLength(6)
    })

    getContext().setMediaSuspended(true)
    await act(async () => {
      releaseMedia()
      await sleep(20)
    })
    getContext().cancelDescendantMedia(['leaf-7', 'leaf-8'])

    await act(async () => {
      getContext().setMediaSuspended(false)
    })
    await waitFor(() => {
      expect(getContext().getConcept('leaf-6').media).toBeDefined()
    })
    expect(fetchedLeafNames(apiFns)).toEqual(LEAF_NAMES.slice(0, 6))
    expect(getContext().getConcept('leaf-7').media).toBeUndefined()
    expect(getContext().getConcept('leaf-8').media).toBeUndefined()
    expect(errors).toEqual([])
  })

  it('restores media for cancelled names requested again while their fill is in flight', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()
    addLeafDescendants(store, LEAF_NAMES)
    const releaseMedia = gateMedia(apiFns)

    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
    })
    getContext().cancelDescendantMedia(['leaf-7', 'leaf-8'])
    await act(async () => {
      await getContext().loadConceptChildren('old-parent')
    })

    await act(async () => {
      releaseMedia()
    })
    await waitFor(() => {
      expect(getContext().getConcept('leaf-8').media).toBeDefined()
    })
    expect(fetchedLeafNames(apiFns)).toEqual(LEAF_NAMES)
    expect(errors).toEqual([])
  })

  it('holds the retry attempt while suspended', async () => {
    const { apiFns, errors, getContext, store } = await renderTaxonomy()
    addLeafDescendants(store, LEAF_NAMES)

    const apiPayloadImpl = apiFns.apiPayload.getMockImplementation()
    let leafOneAttempts = 0
    apiFns.apiPayload.mockImplementation(async (fn, value, ignoreError) => {
      if (fn === getMedia && value === 'leaf-1') {
        leafOneAttempts += 1
        if (leafOneAttempts === 1) return undefined
      }
      if (fn === getMedia && value === 'leaf-8') {
        getContext().setMediaSuspended(true)
      }
      return apiPayloadImpl(fn, value, ignoreError)
    })

    await act(async () => {
      await getContext().loadConceptDescendants(getContext().getConcept('old-parent'))
      await sleep(20)
    })
    expect(leafOneAttempts).toBe(1)

    await act(async () => {
      getContext().setMediaSuspended(false)
    })
    await waitFor(() => {
      expect(getContext().getConcept('leaf-1').media).toBeDefined()
    })
    expect(leafOneAttempts).toBe(2)
    expect(errors).toEqual([])
  })
})

describe('TaxonomyProvider removeConcept', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('removes a leaf concept and cleans up parent children and aliases', async () => {
    const { errors, getContext } = await renderTaxonomy()
    const priorTaxonomy = getContext().taxonomy

    let returnedTaxonomy
    await act(async () => {
      returnedTaxonomy = getContext().removeConcept('new-parent')
    })

    expect(returnedTaxonomy).toBe(getContext().taxonomy)
    expect(getContext().taxonomy).not.toBe(priorTaxonomy)
    expect(getContext().getConcept('new-parent')).toBeNull()
    expect(getContext().getConcept('new-parent-alias')).toBeNull()
    expect(getContext().getConcept('root').children).toEqual(['old-parent'])
    expect(errors).toEqual([])
  })

  it('fails fast when removing a missing concept', async () => {
    const { getContext } = await renderTaxonomy()

    expect(() => getContext().removeConcept('missing-concept')).toThrow(
      /Cannot remove missing concept from taxonomy: missing-concept/
    )
  })
})
