import { query } from '../../shared/api'
import { listConfig, type ListKind } from './listConfig'

export const pageSize = 20

export function listFilters(kind: ListKind, search: URLSearchParams) {
  const config = listConfig[kind]
  const selected = search.get('status')
  // An explicit empty status selects all records even when the queue defaults to pending.
  const status = selected !== null && Object.hasOwn(config.statuses || {}, selected)
    ? selected
    : config.defaultStatus || ''
  const pageStart = Number(search.get('offset'))
  const offset = Number.isSafeInteger(pageStart) && pageStart > 0 && pageStart % pageSize === 0 ? pageStart : 0
  const myAudit = search.get('scope') !== 'all'
  const keys = kind === 'recruitments'
    ? ['category', 'school_id', 'city_id']
    : kind === 'audit' ? ['object_id', 'action', ...(myAudit ? [] : ['actor_id'])] : []
  const params = Object.fromEntries(keys.filter(key => search.get(key)).map(key => [key, search.get(key)!]))
  return { status, offset, myAudit, keys, params }
}

export function listPath(kind: ListKind, { status, offset, params, myAudit }: ReturnType<typeof listFilters>) {
  const path = kind === 'jobs' ? '/jobs/assets' : kind === 'audit' && myAudit ? '/audit/mine' : '/' + kind
  return query(path, { status, offset, limit: pageSize + 1, ...params })
}
