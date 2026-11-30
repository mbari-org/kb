import { isPendingName } from '@/lib/concept/state/name'
import { isPendingAdd } from '@/lib/model/history'

const isRenameOfChildAdd = (rename, childAdd) =>
  isPendingName(rename) &&
  rename.oldValue === childAdd.recordedName &&
  new Date(rename.creationTimestamp) > new Date(childAdd.creationTimestamp)

const pendingRenameOf = (pendingHistory, childAdd) => pendingHistory.find(item => isRenameOfChildAdd(item, childAdd))

const withCurrentChildNames = pendingHistory =>
  pendingHistory.map(item => {
    if (!isPendingAdd(item)) return item
    const recorded = { ...item, recordedName: item.newValue }
    const rename = pendingRenameOf(pendingHistory, recorded)
    return { ...recorded, newValue: rename ? rename.newValue : item.newValue }
  })

export { isRenameOfChildAdd, pendingRenameOf, withCurrentChildNames }
