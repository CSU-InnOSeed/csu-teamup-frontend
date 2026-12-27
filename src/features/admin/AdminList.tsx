import { useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { admin } from '../../shared/api'
import { useEntries, useResource, useSchoolChoices } from '../../shared/hooks'
import { categoryNames, type Entry } from '../../shared/model'
import { Empty, Failure, Skeleton } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Section } from '../../shared/ui/Layout'
import { Pager } from '../../shared/ui/Pager'
import { ReasonModal } from '../../shared/ui/ReasonModal'
import { SchoolSelect } from './SchoolSelect'
import { SuggestionReview } from './SuggestionReview'
import { sectionTitle } from './navigation'
import { CreateAdmin } from './AdminRoles'
import { AdminTitle } from './components'
import { listConfig, type ListKind, type ListRow } from './listConfig'
import { listFilters, listPath, pageSize } from './listQuery'
import { Icon } from '../../shared/ui/Icon'
import { ListTable } from './ListTable'
import type { RowAction } from './rowActions'

export function AdminList({ kind }: { kind: ListKind }) {
  const config = listConfig[kind]
  const title = sectionTitle(kind)
  const [search, setSearch] = useSearchParams()
  const location = useLocation()
  const filters = listFilters(kind, search)
  const { status, offset, myAudit, keys, params } = filters
  function readFilters(form: HTMLFormElement) {
    const data = new FormData(form)
    return Object.fromEntries(keys.map(key => [key, String(data.get(key) ?? params[key] ?? '').trim()]))
  }
  function setOffset(value: number, nextStatus = status, fields = params, mine = myAudit) {
    const next = new URLSearchParams()
    if (kind === 'audit' && !mine) next.set('scope', 'all')
    for (const [key, field] of Object.entries(fields)) {
      if (field) next.set(key, field)
    }
    if (nextStatus || config.defaultStatus) next.set('status', nextStatus)
    if (value) next.set('offset', String(value))
    if (next.toString() === search.toString()) state.reload()
    else setSearch(next, { replace: true })
  }
  const [choice, setChoice] = useState<RowAction>()
  const [suggestion, setSuggestion] = useState<ListRow>()
  const [notice, setNotice] = useState('')
  const [creating, setCreating] = useState(false)
  const cities = useEntries(kind === 'recruitments' ? '/cities' : null, admin)
  const schools = useSchoolChoices(kind === 'recruitments')
  const [selection, setSelection] = useState<{ key: string; entry?: Entry }>()
  const school = selection?.key === location.key || selection?.entry?.id === params.school_id
    ? selection?.entry
    : params.school_id ? { id: params.school_id, name: '学校编号 ' + params.school_id } : undefined
  function setSchool(entry?: Entry) {
    setSelection({ key: location.key, entry })
  }
  const state = useResource<(ListRow | { recruitment: ListRow })[]>(
    listPath(kind, filters),
    admin,
    kind === 'feedback' ? 30000 : 0,
  )
  const rows = (state.data || [])
    .slice(0, pageSize)
    .map((item) =>
      'recruitment' in item && typeof item.recruitment === 'object' && item.recruitment
        ? item.recruitment
        : (item as ListRow),
    )
  const busy = state.loading || state.refreshing
  return (
    <>
      <AdminTitle title={title}>
        {kind !== 'admins' && !state.error && state.data && rows.length > 0 && (
          <small className="list-count" role="status">
            第 {offset + 1}–{offset + rows.length} 条{kind === 'feedback' && ' · 每 30 秒更新'}
          </small>
        )}
        {kind === 'admins' && (
          <button className="button primary" onClick={() => setCreating(true)}>
            新增管理员
          </button>
        )}
      </AdminTitle>
      <Section className="list-panel">
        <form
          className="admin-filter" aria-label={title + '筛选'} data-quick={!keys.length || undefined}
          key={search.toString()}
          onSubmit={(event) => {
            event.preventDefault()
            setNotice('')
            setOffset(0, status, readFilters(event.currentTarget))
          }}
        >
          {config.statuses && (
            <Field label="状态">
              <select
                value={status}
                onChange={(e) => {
                  setNotice('')
                  setOffset(0, e.target.value, readFilters(e.currentTarget.form!))
                }}
              >
                {Object.entries(config.statuses).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {kind === 'recruitments' && (
            <>
              <Field label="分类">
                <select name="category" defaultValue={params.category}>
                  <option value="">全部分类</option>
                  {Object.entries(categoryNames).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <SchoolSelect
                entries={schools.data} value={school} onChange={setSchool}
                disabled={schools.loading || !!schools.error} all
              />
              <Field label="城市">
                <select key={String(cities.loading)} disabled={cities.loading || !!cities.error} name="city_id" defaultValue={params.city_id}>
                  <option value="">全部城市</option>
                  {cities.data?.map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}
                    </option>
                  ))}
                </select>
              </Field>
              <button className="button" disabled={busy}>
                {busy ? '查询中…' : '查询'}
              </button>
            </>
          )}
          {kind === 'audit' && (
            <>
              <Field label="可查询范围">
                <select
                  value={myAudit ? 'mine' : 'all'}
                  onChange={(e) => {
                    setOffset(0, '', {}, e.target.value === 'mine')
                  }}
                >
                  <option value="mine">本人操作</option>
                  <option value="all">全局审计</option>
                </select>
              </Field>
              {!myAudit && (
                <Field label="操作人编号">
                  <input defaultValue={params.actor_id} name="actor_id" inputMode="numeric" pattern="[0-9]*" />
                </Field>
              )}
              <Field label="对象编号">
                <input defaultValue={params.object_id} name="object_id" inputMode="numeric" pattern="[0-9]*" />
              </Field>
              <Field label="动作">
                <input defaultValue={params.action} name="action" />
              </Field>
              <button className="button" disabled={busy}>
                {busy ? '查询中…' : '查询'}
              </button>
            </>
          )}
          {keys.length > 0 && (
            <button type="button" className="button" onClick={(event) => {
              event.currentTarget.form?.reset()
              setSchool(undefined)
              setNotice('')
              setOffset(0, '', {})
            }}>
              重置筛选
            </button>
          )}
          {!keys.length && (
            <button type="button" className="button" disabled={busy} onClick={state.reload}>
              <Icon name="refresh" size={16} />{busy ? '刷新中…' : '刷新'}
            </button>
          )}
          {kind === 'admins' && rows.length > 0 && <small className="list-count">第 {offset + 1}–{offset + rows.length} 条</small>}
        </form>
        {kind === 'recruitments' && (
          <Failure error={schools.error || cities.error} retry={() => { schools.reload(); cities.reload() }} />
        )}
        {notice && (
          <p className="banner" role="status">
            {notice}
          </p>
        )}
        <Failure error={state.error} retry={state.reload} />
        {state.loading && <Skeleton count={1} />}
        {!state.error && state.data && !rows.length && (
          <Empty
            title="暂无符合条件的记录"
            action={offset ? <button className="button" onClick={() => setOffset(0)}>回到第一页</button> : undefined}
          />
        )}
        {!state.error && rows.length > 0 && (
          <ListTable
            kind={kind}
            rows={rows}
            disabled={busy}
            onChoose={value => { setNotice(''); setChoice(value) }}
            onSuggest={row => { setNotice(''); setSuggestion(row) }}
          />
        )}
        <Pager
          offset={offset}
          hasNext={(state.data?.length || 0) > pageSize}
          setOffset={(value) => {
            setNotice('')
            setOffset(value)
          }}
        />
      </Section>
      {suggestion && (
        <SuggestionReview
          reload={state.reload}
          row={suggestion}
          close={() => setSuggestion(undefined)}
          done={() => {
            setSuggestion(undefined)
            setNotice('已处理「' + suggestion.school + '」的补录申请，结果已发送给申请人。')
            if (status === 'OPEN' && rows.length === 1 && offset) setOffset(offset - pageSize)
            else state.reload()
          }}
        />
      )}
      {choice && (
        <ReasonModal
          reload={state.reload}
          title={choice.label + ' · ' + choice.target}
          caption={'确认' + choice.label}
          fieldLabel={choice.body ? null : choice.property === 'resolution' ? '处理结论' : '原因'}
          close={() => setChoice(undefined)}
          required={choice.required}
          submit={async (reason) => {
            await admin.getJson(choice.path, {
              method: choice.method || 'POST',
              body: choice.body || { [choice.property || 'reason']: reason },
            })
            setNotice(choice.target + ' 已完成' + choice.label)
            setChoice(undefined)
            const leavesFilter = (kind === 'appeals' && status === 'OPEN') ||
              (kind === 'users' && status && (choice.path.endsWith('/complete-deletion') ||
                (status !== 'CURRENT' && /\/(disable|restore)$/.test(choice.path))))
            if (leavesFilter && rows.length === 1 && offset) setOffset(offset - pageSize)
            else state.reload()
          }}
        />
      )}
      {creating && (
        <CreateAdmin
          close={() => setCreating(false)}
          done={() => {
            setCreating(false)
            state.reload()
          }}
        />
      )}
    </>
  )
}
