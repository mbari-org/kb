import { useState } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from '@mui/material/styles'
import { describe, expect, it, vi } from 'vitest'

import EditAliasActions from '@/components/kb/panels/concepts/concept/change/staged/aliases/edit/EditAliasActions'
import EditAliasContent from '@/components/kb/panels/concepts/concept/change/staged/aliases/edit/EditAliasContent'

import ConceptContext from '@/contexts/panels/concepts/ConceptContext'
import ConceptStagedContext from '@/contexts/panels/concepts/ConceptStagedContext'
import ConceptModalContext from '@/contexts/panels/concepts/modal/ConceptModalContext'
import ConceptModalDataContext from '@/contexts/panels/concepts/modal/ConceptModalDataContext'
import PanelDataContext from '@/contexts/panel/data/PanelDataContext'
import TaxonomyContext from '@/contexts/taxonomy/TaxonomyContext'

import { EMPTY_ALIAS } from '@/lib/model/aliases'
import { CONCEPT_STATE } from '@/lib/constants/conceptState.js'
import kbTheme from '@/lib/theme'
import CONFIG from '@/lib/config'

const { BUTTON } = CONFIG
const { AUTHOR, NAME } = CONFIG.PANELS.CONCEPTS.ALIASES
const DEBOUNCE_SETTLE_MS = 400

const stagedAddAlias = {
  action: CONCEPT_STATE.ALIAS.ADD,
  author: 'maint',
  index: 0,
  name: 'Alias - A',
  nameType: 'Common',
}

const persistedAlias = {
  action: CONCEPT_STATE.NO_ACTION,
  author: 'maint',
  index: 0,
  name: 'Alias - A',
  nameType: 'Common',
}

const AddAliasHarness = ({
  aliasAction = CONCEPT_STATE.ALIAS.ADD,
  aliasIndex = 1,
  initialAliasItem = EMPTY_ALIAS,
  modifyConcept = vi.fn(),
  names = ['A', 'wolf'],
  stagedAliases = [stagedAddAlias],
}) => {
  const [modalData, setModalData] = useState({
    action: aliasAction,
    aliasIndex,
    aliasItem: initialAliasItem,
    modified: { author: false, name: false, nameType: false },
  })

  const stagedState = { aliases: stagedAliases, children: [], name: { action: 'None', value: 'A' } }

  return (
    <ThemeProvider theme={kbTheme}>
      <ConceptContext.Provider value={{ pending: () => [] }}>
        <ConceptModalContext.Provider value={{ closeModal: vi.fn(), setModal: vi.fn(), setModalData }}>
          <ConceptModalDataContext.Provider value={{ modalData }}>
            <ConceptStagedContext.Provider value={{ confirmReset: null, modifyConcept, stagedState }}>
              <PanelDataContext.Provider value={{ pendingHistory: [] }}>
                <TaxonomyContext.Provider value={{ getNames: () => names }}>
                  <EditAliasContent />
                  <EditAliasActions />
                </TaxonomyContext.Provider>
              </PanelDataContext.Provider>
            </ConceptStagedContext.Provider>
          </ConceptModalDataContext.Provider>
        </ConceptModalContext.Provider>
      </ConceptContext.Provider>
    </ThemeProvider>
  )
}

const settleDebounce = () => act(() => new Promise(resolve => setTimeout(resolve, DEBOUNCE_SETTLE_MS)))

const nameInput = () => screen.getByRole('textbox', { name: new RegExp(NAME) })
const authorInput = () => screen.getByRole('textbox', { name: new RegExp(AUTHOR) })
const stageButton = () => screen.getByRole('button', { name: BUTTON.STAGE })

describe('Add Alias duplicate staged name', () => {
  it('disables Stage for a name already staged as an alias', async () => {
    const user = userEvent.setup()
    render(<AddAliasHarness />)

    await user.type(nameInput(), 'Alias - A')
    await settleDebounce()

    expect(stageButton()).toBeDisabled()
  })

  it('keeps Stage disabled for a duplicate name typed right after the author', async () => {
    const user = userEvent.setup()
    render(<AddAliasHarness />)

    await user.type(nameInput(), 'Alias - A')
    await user.type(authorInput(), 'maint')
    await settleDebounce()

    expect(stageButton()).toBeDisabled()
  })

  it('does not stage a duplicate name submitted before the debounce settles', async () => {
    const user = userEvent.setup()
    const modifyConcept = vi.fn()
    render(<AddAliasHarness modifyConcept={modifyConcept} />)

    await user.type(authorInput(), 'maint')
    await settleDebounce()
    await user.type(nameInput(), 'Alias - A')
    await user.click(stageButton())

    expect(modifyConcept).not.toHaveBeenCalled()
  })

  it('enables Stage for a new name once the debounce settles', async () => {
    const user = userEvent.setup()
    render(<AddAliasHarness />)

    await user.type(nameInput(), 'Alias - B')
    await user.type(authorInput(), 'maint')
    await settleDebounce()

    expect(stageButton()).toBeEnabled()
  })

  it('still stages an author-only edit of an existing alias whose name is in the taxonomy', async () => {
    const user = userEvent.setup()
    const modifyConcept = vi.fn()
    render(
      <AddAliasHarness
        aliasAction={CONCEPT_STATE.ALIAS.EDIT}
        aliasIndex={0}
        initialAliasItem={persistedAlias}
        modifyConcept={modifyConcept}
        names={['A', 'wolf', 'Alias - A']}
        stagedAliases={[persistedAlias]}
      />
    )

    await user.type(authorInput(), '2')
    await settleDebounce()
    await user.click(stageButton())

    expect(modifyConcept).toHaveBeenCalledWith(expect.objectContaining({ type: CONCEPT_STATE.ALIAS.EDIT }))
  })
})
