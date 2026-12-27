import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { admin } from '../../shared/api'
import { useAction } from '../../shared/hooks'
import { Failure, Skeleton } from '../../shared/ui/Feedback'
import { Icon } from '../../shared/ui/Icon'
import type { ListRow } from './listConfig'
import { listFilters, listPath, pageSize } from './listQuery'
import type { useReview } from './useReview'

const queues = {
  'verification-requests': { status: 'PENDING', label: '下一条待审核' },
  reports: { status: 'UNRESOLVED', label: '下一条未结举报' },
  feedback: { status: 'OPEN', label: '下一条待处理反馈' },
}
type Queue = keyof typeof queues

function NextReview({ kind }: { kind: Queue }) {
  const { id } = useParams()
  const { search, state } = useLocation()
  const navigate = useNavigate()
  const read = useAction()
  const [empty, setEmpty] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  // Read only on demand. Other reviewers may have finished the next item in the meantime.
  async function openNext() {
    const controller = new AbortController()
    pending.current = controller
    const params = new URLSearchParams(search)
    const filters = listFilters(kind, params)
    const status = kind === 'reports' && ['OPEN', 'IN_REVIEW'].includes(filters.status)
      ? filters.status : queues[kind].status
    const sameQueue = filters.status === status
    let offset = sameQueue ? filters.offset : 0
    const position = sameQueue && Number.isInteger(state?.reviewPosition) ? state.reviewPosition : 0
    const load = () => admin.getJson<ListRow[]>(listPath(kind, { ...filters, offset, status }), {
      signal: controller.signal,
    })
    const eligible = (row: ListRow) => String(row.id) !== id && (
      status === 'UNRESOLVED' ? row.status === 'OPEN' || row.status === 'IN_REVIEW' : row.status === status
    )
    let rows = await load()
    let index = rows.findIndex((row, i) => i >= position && eligible(row))
    if (index < 0) index = rows.findIndex(eligible)
    if (index < 0 && offset) {
      offset = 0
      rows = await load()
      index = rows.findIndex(eligible)
    }
    if (controller.signal.aborted) return
    if (index < 0) {
      setEmpty(true)
      return
    }
    if (sameQueue && offset !== filters.offset) params.delete('offset')
    if (index >= pageSize) params.set('offset', String(offset + pageSize))
    await navigate({ pathname: '/admin/' + kind + '/' + rows[index].id, search: params.toString() }, {
      replace: true, state: { reviewPosition: index % pageSize },
    })
  }

  return (
    <>
      {empty && <span role="status">当前队列已处理完</span>}
      <button className="button primary" disabled={read.busy} onClick={() => void read.run(openNext)}>
        {read.busy ? '查找中…' : empty ? '重新检查待办' : queues[kind].label}
        <Icon name="chevron" size={16} />
      </button>
      <Failure error={read.error} />
    </>
  )
}

type ResultProps = ReturnType<typeof useReview>['result'] & { kind: Queue }

export function ReviewResult({ kind, loading, error, uncertain, receipt, stale, check }: ResultProps) {
  const notice = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (receipt || error) notice.current?.focus()
  }, [receipt, error])
  return (
    <>
      {(receipt || error) && (
        <div ref={notice} tabIndex={-1} className="review-notice stack">
          {receipt && (
            <div className="spread wrap banner">
              <span role="status">{receipt.message}</span>
              {!loading && !error && !stale && receipt.canContinue && <NextReview kind={kind} />}
            </div>
          )}
          <Failure error={error} retry={uncertain ? undefined : check} />
          {(uncertain || stale) && (
            <div className="spread wrap review-check">
              <span>{stale ? '详情仍为提交前的状态。' : '请先核对记录，再决定是否继续处理。'}</span>
              <button className="button" onClick={check}>核对最新状态</button>
            </div>
          )}
        </div>
      )}
      {loading && <Skeleton count={1} />}
    </>
  )
}
