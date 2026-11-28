import { useCallback, useEffect, useRef, useState, use } from 'react'

import Stack from '@mui/material/Stack'

import ConceptNotice from '@/components/kb/panels/concepts/sidebar/ConceptNotice'
import ConceptSelect from '@/components/common/concept/ConceptSelect'
import ConceptsTree from '@/components/kb/panels/concepts/sidebar/tree/ConceptsTree'
import SidebarSelectAuxiliary from '@/components/kb/panels/concepts/sidebar/select/SidebarSelectAuxiliary'

import ConceptContext from '@/contexts/panels/concepts/ConceptContext'
import RefreshContext from '@/contexts/refresh/RefreshContext'
import SelectedContext from '@/contexts/selected/SelectedContext'

import CONFIG from '@/lib/config'

const ConceptsSidebar = () => {
  const { concept, prepareConceptSwitch, staleConceptName } = use(ConceptContext)
  const { concepts, updateSelected } = use(SelectedContext)
  const { clearWasRefreshed, wasRefreshed } = use(RefreshContext)

  const [autoExpand, setAutoExpand] = useState(null)

  const scrollToConceptRef = useRef(() => {})

  const registerScrollFn = useCallback(scrollHandler => {
    scrollToConceptRef.current = scrollHandler || (() => {})
  }, [])

  const handleScroll = useCallback(() => {
    scrollToConceptRef.current?.()
  }, [])

  useEffect(() => {
    if (!wasRefreshed) return
    const timer = setTimeout(clearWasRefreshed, 5000)
    return () => clearTimeout(timer)
  }, [clearWasRefreshed, wasRefreshed])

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

  const noticeMessage = wasRefreshed
    ? CONFIG.PANELS.CONCEPTS.NOTICE.REFRESHED
    : staleConceptName === concept.name
      ? CONFIG.PANELS.CONCEPTS.NOTICE.STALE
      : null

  return (
    <Stack sx={{ gap: 1, height: '100%', ml: 1, mr: 1, position: 'relative', pt: 3.05 }}>
      <ConceptNotice message={noticeMessage} />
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
