import { describe, expect, it } from 'vitest'

import { implicitAddAccepts, implicitDeleteRejects, withDependents } from '@/lib/concept/pending/childAddDependents'

import { PENDING } from '@/lib/constants/pending.js'

const addItem = {
  id: 'add',
  concept: 'data file',
  field: 'Concept.child',
  action: 'Add',
  newValue: 'spin',
  recordedName: 'spinning',
  creationTimestamp: '2026-11-30T13:00:00Z',
}
const parentEdit = {
  id: 'parent',
  concept: 'spin',
  field: 'Concept.parent',
  action: 'Edit',
  oldValue: 'data file',
  newValue: 'behavior',
}
const rename = {
  id: 'rename',
  concept: 'spin',
  field: 'ConceptName',
  action: 'Edit',
  oldValue: 'spinning',
  newValue: 'spin',
  creationTimestamp: '2026-11-30T14:00:00Z',
}
const alias = { id: 'alias', concept: 'spin', field: 'ConceptName', action: 'Add', newValue: 'whirling dervish' }
const unrelatedAdd = {
  id: 'other-add',
  concept: 'data file',
  field: 'Concept.child',
  action: 'Add',
  newValue: 'dolphin',
  recordedName: 'dolphin',
}
const unrelatedParentEdit = {
  id: 'other-parent',
  concept: 'dolphin',
  field: 'Concept.parent',
  action: 'Edit',
  oldValue: 'data file',
  newValue: 'behavior',
}
const pendingHistory = [addItem, alias, parentEdit, rename, unrelatedAdd, unrelatedParentEdit]

describe('withDependents when rejecting an Add Child', () => {
  it('places the parent change and rename of a renamed child ahead of its rejected add', () => {
    expect(withDependents(PENDING.APPROVAL.REJECT, [addItem], pendingHistory)).toEqual([parentEdit, rename, addItem])
  })

  it('does not repeat dependents that are already selected', () => {
    expect(withDependents(PENDING.APPROVAL.REJECT, [parentEdit, addItem], pendingHistory)).toEqual([
      rename,
      parentEdit,
      addItem,
    ])
  })

  it('adds nothing when the child has no later parent change or rename', () => {
    const plainAdd = { ...unrelatedAdd, id: 'plain-add' }
    expect(withDependents(PENDING.APPROVAL.REJECT, [plainAdd], [plainAdd, alias])).toEqual([plainAdd])
  })
})

describe('withDependents when a later Add Child reuses the old name of a rename', () => {
  const laterAdd = {
    id: 'later-add',
    concept: 'data file',
    field: 'Concept.child',
    action: 'Add',
    newValue: 'spinning',
    recordedName: 'spinning',
    creationTimestamp: '2026-11-30T15:00:00Z',
  }

  it('does not pull the earlier rename into rejecting the later Add Child', () => {
    expect(withDependents(PENDING.APPROVAL.REJECT, [laterAdd], [rename, laterAdd])).toEqual([laterAdd])
  })

  it('does not pull the later Add Child into approving the earlier rename', () => {
    expect(withDependents(PENDING.APPROVAL.ACCEPT, [rename], [rename, laterAdd])).toEqual([rename])
  })
})

describe('withDependents when approving a rename', () => {
  it('adds the older Add Child that names the old name, ahead of the rename', () => {
    expect(withDependents(PENDING.APPROVAL.ACCEPT, [rename], pendingHistory)).toEqual([addItem, rename])
  })

  it('adds nothing when no Add Child names the old name', () => {
    expect(withDependents(PENDING.APPROVAL.ACCEPT, [rename], [rename, unrelatedAdd])).toEqual([rename])
  })
})

describe('withDependents when approving a child delete', () => {
  it('adds the pending add of that child, ahead of the delete', () => {
    const dolphinDelete = { id: 'dolphin-delete', concept: 'object', field: 'Concept.child', action: 'Delete', oldValue: 'dolphin' }
    expect(withDependents(PENDING.APPROVAL.ACCEPT, [dolphinDelete], [unrelatedAdd, dolphinDelete])).toEqual([
      unrelatedAdd,
      dolphinDelete,
    ])
  })
})

describe('withDependents when approving an Add Child', () => {
  it('leaves the items unchanged', () => {
    expect(withDependents(PENDING.APPROVAL.ACCEPT, [addItem], pendingHistory)).toEqual([addItem])
  })
})

describe('implicitDeleteRejects', () => {
  const spinDelete = { id: 'spin-delete', concept: 'data file', field: 'Concept.child', action: 'Delete', oldValue: 'spin' }
  const otherParentDelete = { id: 'other-delete', concept: 'object', field: 'Concept.child', action: 'Delete', oldValue: 'spin' }

  it('returns the pending delete of the approved add child under the same parent', () => {
    expect(implicitDeleteRejects(PENDING.APPROVAL.ACCEPT, [addItem], [addItem, otherParentDelete, spinDelete])).toEqual([
      spinDelete,
    ])
  })

  it('returns the pending delete of the new name when rejecting a rename, and nothing when approving it', () => {
    const rename = {
      id: 'rename',
      concept: 'spin-2',
      field: 'ConceptName',
      action: 'Edit',
      oldValue: 'spin',
      newValue: 'spin-2',
    }
    const renamedDelete = {
      id: 'renamed-delete',
      concept: 'data file',
      field: 'Concept.child',
      action: 'Delete',
      oldValue: 'spin-2',
    }
    const history = [rename, spinDelete, renamedDelete]

    expect(implicitDeleteRejects(PENDING.APPROVAL.REJECT, [rename], history)).toEqual([renamedDelete])
    expect(implicitDeleteRejects(PENDING.APPROVAL.ACCEPT, [rename], history)).toEqual([])
  })

  it('returns nothing when approving a delete or rejecting an add', () => {
    expect(implicitDeleteRejects(PENDING.APPROVAL.ACCEPT, [spinDelete], [addItem, spinDelete])).toEqual([])
    expect(implicitDeleteRejects(PENDING.APPROVAL.REJECT, [addItem], [addItem, spinDelete])).toEqual([])
  })
})

describe('implicitAddAccepts', () => {
  const spinDelete = { id: 'spin-delete', concept: 'data file', field: 'Concept.child', action: 'Delete', oldValue: 'spin' }
  const otherParentDelete = { id: 'other-delete', concept: 'object', field: 'Concept.child', action: 'Delete', oldValue: 'spin' }

  it('returns the pending add of the rejected delete child under the same parent', () => {
    expect(implicitAddAccepts(PENDING.APPROVAL.REJECT, [spinDelete], [addItem, spinDelete])).toEqual([addItem])
  })

  it('returns nothing when approving a delete or rejecting an add', () => {
    expect(implicitAddAccepts(PENDING.APPROVAL.ACCEPT, [spinDelete], [addItem, spinDelete])).toEqual([])
    expect(implicitAddAccepts(PENDING.APPROVAL.REJECT, [addItem], [addItem, spinDelete])).toEqual([])
  })

  it('returns nothing when the matching add is under a different parent', () => {
    expect(implicitAddAccepts(PENDING.APPROVAL.REJECT, [otherParentDelete], [addItem, otherParentDelete])).toEqual([])
  })
})
