import { useCallback, useRef, useState, use } from 'react'

import Stack from '@mui/material/Stack'

import ConceptNotice from '@/components/kb/panels/concepts/sidebar/ConceptNotice'
import ConceptSelect from '@/components/common/concept/ConceptSelect'
import ConceptsTree from '@/components/kb/panels/concepts/sidebar/tree/ConceptsTree'
import SidebarSelectAuxiliary from '@/components/kb/panels/concepts/sidebar/select/SidebarSelectAuxiliary'

import ConceptContext from '@/contexts/panels/concepts/ConceptContext'
import SelectedContext from '@/contexts/selected/SelectedContext'

const ConceptsSidebar = ({ notice = null }) => {
  const { concept, prepareConceptSwitch } = use(ConceptContext)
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
    <Stack sx={{ gap: 1, height: '100%', ml: 1, mr: 1, pt: 3.05 }}>
      <ConceptSelect
        auxiliaryComponent={<SidebarSelectAuxiliary concepts={concepts} onScrollToConcept={handleScroll} />}
        conceptName={concept.name}
        doConceptSelected={doConceptSelected}
        width='auto'
      />
      <ConceptNotice message={notice} />
      <ConceptsTree autoExpand={autoExpand} registerScrollFn={registerScrollFn} setAutoExpand={setAutoExpand} />
    </Stack>
  )
}

export default ConceptsSidebar
