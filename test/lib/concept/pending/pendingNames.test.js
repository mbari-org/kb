import { describe, expect, it } from 'vitest'

import { withCurrentChildNames } from '@/lib/concept/pending/pendingNames'

const rename = {
  id: 'rename',
  concept: 'spin',
  field: 'ConceptName',
  action: 'Edit',
  oldValue: 'spinning',
  newValue: 'spin',
  creationTimestamp: '2026-11-30T14:00:00Z',
}
const childAdd = {
  id: 'add',
  concept: 'data file',
  field: 'Concept.child',
  action: 'Add',
  newValue: 'spinning',
  creationTimestamp: '2026-11-30T13:00:00Z',
}
const laterChildAdd = { ...childAdd, id: 'later-add', creationTimestamp: '2026-11-30T15:00:00Z' }
const otherAdd = {
  id: 'other',
  concept: 'data file',
  field: 'Concept.child',
  action: 'Add',
  newValue: 'dolphin',
  creationTimestamp: '2026-11-30T13:00:00Z',
}

describe('withCurrentChildNames', () => {
  it('gives a renamed child add its current name and keeps the recorded name', () => {
    expect(withCurrentChildNames([rename, childAdd])[1]).toEqual({
      ...childAdd,
      newValue: 'spin',
      recordedName: 'spinning',
    })
  })

  it('keeps the stored name of a child add made after another concept was renamed from that name', () => {
    expect(withCurrentChildNames([rename, laterChildAdd])[1]).toEqual({ ...laterChildAdd, recordedName: 'spinning' })
  })

  it('records the stored name for a child add without a rename', () => {
    expect(withCurrentChildNames([otherAdd])[0]).toEqual({ ...otherAdd, recordedName: 'dolphin' })
  })

  it('leaves other rows as they are', () => {
    expect(withCurrentChildNames([rename])[0]).toBe(rename)
  })
})
