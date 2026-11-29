import { use, useEffect, useRef } from 'react'

import ConceptContext from '@/contexts/panels/concepts/ConceptContext'

import useDeleteConceptModal from './useDeleteConceptModal'

const PendingDeleteRequest = () => {
  const { clearPendingDeleteRequest, concept, pendingDeleteRequest } = use(ConceptContext)
  const openDeleteModal = useDeleteConceptModal()
  const handledRequestRef = useRef(null)

  useEffect(() => {
    if (!pendingDeleteRequest || concept?.name !== pendingDeleteRequest.conceptName) return
    if (handledRequestRef.current === pendingDeleteRequest) return
    handledRequestRef.current = pendingDeleteRequest
    openDeleteModal({ pendingDelete: pendingDeleteRequest.item })
    setTimeout(clearPendingDeleteRequest, 0)
  }, [clearPendingDeleteRequest, concept, openDeleteModal, pendingDeleteRequest])

  return null
}

export default PendingDeleteRequest
