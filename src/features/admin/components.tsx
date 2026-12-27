import { type ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { Icon } from '../../shared/ui/Icon'
import './tables.css'

export function AdminTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="spread admin-heading">
      <h1>{title}</h1>
      {children}
    </header>
  )
}

export function BackToList() {
  const { id } = useParams()
  const { pathname, search, state } = useLocation()
  return (
    <Link
      className="button"
      to={{ pathname: pathname.replace(/\/[^/]+\/?$/, ''), search }}
      state={{ returnId: id, position: state?.reviewPosition }}
    >
      <Icon name="back" size={16} />返回列表
    </Link>
  )
}

const tones: Record<string, string> = {
  OPEN: 'orange', PENDING: 'orange', IN_REVIEW: 'blue', DELETION_PENDING: 'orange',
  APPROVED: 'green', ACTIVE: 'green', RESOLVED: 'green', REJECTED: 'red', DISABLED: 'red', REVOKED: 'red',
}

export function StatusBadge({ status, children }: { status: string; children: ReactNode }) {
  return <span className={'badge ' + (tones[status] || '')}>{children}</span>
}

export function RecordCell({ field, label, children }: { field: string; label: string; children: ReactNode }) {
  return (
    <td data-field={field}>
      <span className="record-label" aria-hidden="true">{label}</span>
      <span className="record-value">{children}</span>
    </td>
  )
}

type TableProps = { headings: string[]; children: ReactNode; records?: string; caption?: string }
export function Table({ headings, children, records, caption }: TableProps) {
  return (
    <div className={records ? 'table-wrap records-wrap' : 'table-wrap'}>
      <table data-kind={records} aria-label={caption}>
        <thead>
          <tr>
            {headings.map((heading) => (
              <th scope="col" key={heading}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
