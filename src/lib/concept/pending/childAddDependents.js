import { isPendingName } from '@/lib/concept/state/name'
import { isRenameOfChildAdd, pendingRenameOf } from '@/lib/concept/pending/pendingNames'
import { ACTION } from '@/lib/constants'
import { HISTORY_FIELD } from '@/lib/constants/historyField.js'
import { PENDING } from '@/lib/constants/pending.js'
import { isPendingAdd, isPendingDelete } from '@/lib/model/history'

const childAddDependents = (add, pendingHistory) => {
  const rename = pendingRenameOf(pendingHistory, add)
  return pendingHistory.filter(
    item =>
      (item.field === HISTORY_FIELD.PARENT && item.action === ACTION.EDIT && item.concept === add.newValue) ||
      item === rename
  )
}

const renamedChildAdds = (rename, pendingHistory) =>
  pendingHistory.filter(item => isPendingAdd(item) && isRenameOfChildAdd(rename, item))

const deletedChildAdds = (deletion, pendingHistory) =>
  pendingHistory.filter(item => isPendingAdd(item) && item.newValue === deletion.oldValue)

const acceptedDependents = (item, pendingHistory) => {
  if (isPendingName(item)) return renamedChildAdds(item, pendingHistory)
  if (isPendingDelete(item)) return deletedChildAdds(item, pendingHistory)
  return []
}

const withNewDependents = (items, dependents) => {
  const selectedIds = new Set(items.map(item => item.id))
  return [...dependents.filter(item => !selectedIds.has(item.id)), ...items]
}

const withDependents = (approval, items, pendingHistory) => {
  switch (approval) {
    case PENDING.APPROVAL.REJECT:
      return withNewDependents(
        items,
        items.filter(isPendingAdd).flatMap(add => childAddDependents(add, pendingHistory))
      )
    case PENDING.APPROVAL.ACCEPT:
      return withNewDependents(
        items,
        items.flatMap(item => acceptedDependents(item, pendingHistory))
      )
    default:
      return items
  }
}

const implicitDeleteRejects = (approval, items, pendingHistory) => {
  switch (approval) {
    case PENDING.APPROVAL.ACCEPT:
      return items
        .filter(isPendingAdd)
        .flatMap(add =>
          pendingHistory.filter(
            item => isPendingDelete(item) && item.concept === add.concept && item.oldValue === add.newValue
          )
        )

    case PENDING.APPROVAL.REJECT:
      return items
        .filter(isPendingName)
        .flatMap(rename => pendingHistory.filter(item => isPendingDelete(item) && item.oldValue === rename.newValue))

    default:
      return []
  }
}

const implicitAddAccepts = (approval, items, pendingHistory) => {
  switch (approval) {
    case PENDING.APPROVAL.REJECT:
      return items
        .filter(isPendingDelete)
        .flatMap(deletion =>
          pendingHistory.filter(
            item => isPendingAdd(item) && item.concept === deletion.concept && item.newValue === deletion.oldValue
          )
        )

    default:
      return []
  }
}

export { childAddDependents, implicitAddAccepts, implicitDeleteRejects, withDependents }
