import type { ListKind, ListRow } from './listConfig'

export type RowAction = {
  path: string
  label: string
  required?: boolean
  property?: string
  method?: string
  body?: unknown
  target?: string
}

export function rowActions(kind: ListKind, row: ListRow): RowAction[] {
  const path = '/' + kind + '/' + row.id
  switch (kind) {
    case 'users': {
      if (row.status === 'DISABLED') return [{ path: path + '/restore', label: '恢复' }]
      if (row.status === 'DELETION_PENDING') return [{ path: path + '/complete-deletion', label: '标记完成注销' }]
      if (row.status !== 'ACTIVE') return []
      const rename = row.pending_username && row.username_request_id
        ? ['approve', 'reject'].map(decision => ({
            path: path + '/username-review',
            label: (decision === 'approve' ? '通过' : '驳回') + '改名为「' + row.pending_username + '」',
            body: { request_id: row.username_request_id, decision },
          }))
        : []
      return [
        ...rename,
        { path: path + '/disable', label: '禁用', required: true },
        { path: path + '/revoke-sessions', label: '撤销会话' },
      ]
    }
    case 'appeals':
      return row.status === 'RESOLVED' ? [] :
        [{ path: path + '/resolve', label: '填写结论', property: 'resolution', required: true }]
    case 'jobs':
      return [{ path: '/jobs/assets/' + row.id + '/retry', label: '重试清理', body: {} }]
    case 'admins':
      return [{
        path, label: row.status === 'ACTIVE' ? '停用' : '启用',
        method: 'PATCH', body: { enabled: row.status !== 'ACTIVE' },
      }]
    default:
      return []
  }
}
