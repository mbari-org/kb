import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createStagedActions, validateConceptInput, validateNameChange } from '@/components/modal/concept/conceptModalUtils'
import CONFIG from '@/lib/config'

const { createActionsMock } = vi.hoisted(() => ({ createActionsMock: vi.fn() }))

vi.mock('@/components/modal/conceptModalFactory', () => ({
  createActions: createActionsMock,
}))

describe('conceptModalUtils validation helpers', () => {
  beforeEach(() => {
    createActionsMock.mockImplementation((props, name) => ({ name, props }))
  })

  it('uses the supplied dismissal label and handler for staged actions', async () => {
    const onDiscard = vi.fn()
    const onStage = vi.fn()
    const actions = createStagedActions({
      dismissLabel: CONFIG.BUTTON.CANCEL,
      name: 'DeleteAliasActions',
      onDiscard,
      onStage,
    })

    expect(actions.props.labels).toEqual([CONFIG.BUTTON.CANCEL, CONFIG.BUTTON.STAGE])
    await actions.props.onAction(CONFIG.BUTTON.CANCEL)
    expect(onDiscard).toHaveBeenCalledOnce()
  })

  it('keeps Discard as the default staged dismissal label', () => {
    createStagedActions({ onStage: vi.fn() })

    expect(createActionsMock.mock.lastCall[0].labels).toEqual([CONFIG.BUTTON.DISCARD, CONFIG.BUTTON.STAGE])
  })

  describe('validateConceptInput', () => {
    const existingNames = ['root', 'Aulacoctena', 'Bathyctena', 'Child']

    it('returns true when input is in existingNames and not omitted', () => {
      expect(validateConceptInput('Aulacoctena', existingNames, ['root', 'Child'])).toBe(true)
      expect(validateConceptInput('  Bathyctena  ', existingNames, ['root'])).toBe(true)
    })

    it('returns false when input is empty or whitespace', () => {
      expect(validateConceptInput('', existingNames)).toBe(false)
      expect(validateConceptInput('   ', existingNames)).toBe(false)
      expect(validateConceptInput(null, existingNames)).toBe(false)
    })

    it('returns false when input is not in existingNames', () => {
      expect(validateConceptInput('NonExistent', existingNames)).toBe(false)
    })

    it('returns false when input is in omitChoices', () => {
      expect(validateConceptInput('Child', existingNames, ['Child'])).toBe(false)
    })
  })

  describe('validateNameChange', () => {
    it('validates new name against current and existing names', () => {
      expect(validateNameChange('NewName', 'OldName', ['OldName', 'root'])).toBe(true)
      expect(validateNameChange('OldName', 'OldName', ['OldName', 'root'])).toBe(false)
      expect(validateNameChange('root', 'OldName', ['OldName', 'root'])).toBe(false)
      expect(validateNameChange('', 'OldName', ['OldName'])).toBe(false)
    })
  })
})
