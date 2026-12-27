import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Icon } from '../../shared/ui/Icon'
import { RecordCell, StatusBadge, Table } from './components'
import { cell, listConfig, type ListKind, type ListRow } from './listConfig'
import { sectionTitle } from './navigation'
import { rowActions, type RowAction } from './rowActions'

type Props = {
  kind: ListKind
  rows: ListRow[]
  disabled: boolean
  onChoose: (action: RowAction) => void
  onSuggest: (row: ListRow) => void
}

export function ListTable({ kind, rows, disabled, onChoose, onSuggest }: Props) {
  const { search, state } = useLocation()
  const title = sectionTitle(kind)
  const fields = listConfig[kind].fields
  const detail = ['verification-requests', 'recruitments', 'reports', 'feedback', 'admins'].includes(kind)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (kind !== 'verification-requests') return
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [kind])

  // Restore the last row after a detail visit. If it has left the queue, focus its successor.
  const previous = rows.findIndex(row => row.id === state?.returnId)
  const position = previous >= 0 ? previous : Math.min(state?.position ?? 0, rows.length - 1)
  const returnLink = useRef<HTMLAnchorElement>(null)
  useLayoutEffect(() => {
    if (!returnLink.current) return
    returnLink.current.focus({ preventScroll: true })
    returnLink.current.scrollIntoView({ block: 'nearest' })
  }, [])

  return (
    <Table
      records={kind}
      caption={title}
      headings={[...fields.map(([, caption]) => caption), ...(kind === 'audit' ? [] : ['操作'])]}
    >
      {rows.map((row, index) => {
        const overdue = kind === 'verification-requests' && row.status === 'PENDING'
          && now - Date.parse(String(row.created_at)) > 86400000
        const actions = rowActions(kind, row)
        const suggestion = kind === 'school-suggestions' && row.status === 'OPEN'
        return (
          <tr key={row.id} className={overdue ? 'overdue' : undefined}>
            {fields.map(([key, label]) => (
              <RecordCell field={key} label={label} key={key}>
                {key === 'status' ? (
                  <StatusBadge status={String(row.status)}>{cell(key, row.status, kind)}</StatusBadge>
                ) : cell(key, row[key], kind)}
                {key === 'created_at' && overdue && <small className="wait-warning">等待超 24 小时</small>}
                {kind === 'verification-requests' && key === 'status' && row.status === 'APPROVED' &&
                  row.current_identity === false && <small className="muted"> 历史记录</small>}
              </RecordCell>
            ))}
            {kind !== 'audit' && (
              <td className="record-actions">
                <div className="inline wrap">
                  {suggestion && (
                    <button className="link-button accent" disabled={disabled} onClick={() => onSuggest(row)}>
                      处理补录
                    </button>
                  )}
                  {detail && (
                    <Link
                      ref={state?.returnId && index === position ? returnLink : null}
                      className="link-button accent"
                      state={{ reviewPosition: index }}
                      to={{ pathname: '/admin/' + kind + '/' + row.id, search }}
                    >
                      查看<Icon name="chevron" size={15} />
                    </Link>
                  )}
                  {actions.map(item => (
                    <button
                      disabled={disabled}
                      key={item.path + item.label}
                      className="link-button accent"
                      onClick={() => onChoose({
                        ...item, target: String(row.username || row.nickname || title) + '（编号 ' + row.id + '）',
                      })}
                    >
                      {item.label}
                    </button>
                  ))}
                  {!detail && !suggestion && !actions.length && <span className="muted">—</span>}
                </div>
              </td>
            )}
          </tr>
        )
      })}
    </Table>
  )
}
