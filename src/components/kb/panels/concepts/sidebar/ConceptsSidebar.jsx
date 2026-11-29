import { useCallback, useRef, useState, use } from 'react'

import Stack from '@mui/material/Stack'

import ConceptNotice from '@/components/kb/panels/concepts/sidebar/ConceptNotice'
import ConceptSelect from '@/components/common/concept/ConceptSelect'
import ConceptsTree from '@/components/kb/panels/concepts/sidebar/tree/ConceptsTree'
import SidebarSelectAuxiliary from '@/components/kb/panels/concepts/sidebar/select/SidebarSelectAuxiliary'

import ConceptContext from '@/contexts/panels/concepts/ConceptContext'
import SelectedContext from '@/contexts/selected/SelectedContext'

import CONFIG from '@/lib/config'

const ConceptsSidebar = () => {
  const { concept, missingConceptName, prepareConceptSwitch } = use(ConceptContext)
  const { concepts, updateSelected } = use(SelectedContext)

  const [autoExpand, setAutoExpand] = useState(null)

  const scrollToConceptRef = useRef(() => {})

  const registerScrollFn = useCallback(scrollHandler => {
    scrollToConceptRef.current = scrollHandler || (() => {})
  }, [])

  const handleScroll = useCallback(() => {
    scrollToConceptRef.current?.()
  }, [])

  if (!concept) return null

  const doConceptSelected = selectedName => {
    if (selectedName && selectedName !== concept.name) {
      prepareConceptSwitch()
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          updateSelected({ concept: selectedName })
          setAutoExpand?.({ expand: true, name: selectedName })
        })
      })
      return false
    }
    setAutoExpand?.({ expand: true, name: selectedName })
    return true
  }

  return (
    <Stack sx={{ gap: 1, height: '100%', ml: 1, mr: 1, position: 'relative', pt: 3.05 }}>
      <ConceptNotice message={missingConceptName ? CONFIG.PANELS.CONCEPTS.NOTICE.MISSING : null} />
      <ConceptSelect
        auxiliaryComponent={<SidebarSelectAuxiliary concepts={concepts} onScrollToConcept={handleScroll} />}
        conceptName={concept.name}
        doConceptSelected={doConceptSelected}
        width='auto'
      />
      <ConceptsTree autoExpand={autoExpand} registerScrollFn={registerScrollFn} setAutoExpand={setAutoExpand} />
    </Stack>
  )
}

export default ConceptsSidebar
