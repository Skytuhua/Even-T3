type Json = { [key: string]: unknown }

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)
const isId = (key: string) => key === 'id' || key.endsWith('Id')

function expandRecord(record: Json, ids: readonly unknown[]) {
  const full = (value: unknown) => (typeof value === 'number' && value in ids ? ids[value] : value)
  for (const key in record) {
    const value = record[key]
    if (isId(key)) record[key] = full(value)
    else if (key.endsWith('Ids') && Array.isArray(value)) record[key] = value.map(full)
    else if (key === 'item' && isObject(value)) expandRecord(value, ids)
  }
}

/**
 * Asked for compact ids, T3 sends each id in a thread once, in an `ids` table, and a number everywhere
 * the id is used. Live updates carry the full ids, so the numbers are put back: a reply that changes
 * after the thread opened then replaces the one shown, and an approval is answered by its real id.
 * The rule is T3's own (`packages/contracts/src/orchestrationV2IdTable.ts`). Changes and returns `snapshot`.
 */
export function expandIds<T extends { ids?: unknown; projection: object }>(snapshot: T): T {
  const { ids } = snapshot
  if (!Array.isArray(ids)) return snapshot
  delete snapshot.ids
  for (const value of Object.values(snapshot.projection)) {
    if (Array.isArray(value)) { for (const record of value) if (isObject(record)) expandRecord(record, ids) }
    else if (isObject(value)) expandRecord(value, ids)
  }
  return snapshot
}
