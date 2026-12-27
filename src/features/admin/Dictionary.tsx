import { useState } from 'react'
import { admin, query } from '../../shared/api'
import { useMutation, useEntries, useResource, useSchoolChoices, useSearchTerm } from '../../shared/hooks'
import { type Category, type Entry } from '../../shared/model'
import { Empty, Failure, Skeleton } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Section } from '../../shared/ui/Layout'
import { Modal } from '../../shared/ui/Modal'
import { Pager } from '../../shared/ui/Pager'
import { SchoolSelect } from './SchoolSelect'
import { AdminTitle, RecordCell, StatusBadge, Table } from './components'

type DictionaryKind = 'cities' | 'schools' | 'campuses' | 'categories'
const dictionaries: Record<DictionaryKind, string> = {
  cities: '城市',
  schools: '学校',
  campuses: '校区',
  categories: '分类',
}
type DictionaryEntry = Partial<Entry> & Partial<Category>
export function Dictionary() {
  const [kind, setKind] = useState<DictionaryKind>('cities')
  const [school, setSchool] = useState<Entry>()
  const schoolId = school?.id || ''
  const [keyword, setKeyword] = useState('')
  const [offset, setOffset] = useState(0)
  const [edit, setEdit] = useState<DictionaryEntry>()
  const schools = useSchoolChoices(kind === 'campuses')
  const term = useSearchTerm(keyword)
  const typing = kind === 'schools' && keyword.trim() !== term
  const cities = useEntries(kind === 'campuses' ? '/cities' : null, admin)
  const paginated = kind === 'schools' || kind === 'cities'
  const path =
    kind === 'campuses'
      ? schoolId
        ? '/schools/' + schoolId + '/campuses'
        : null
      : query('/' + kind, { offset, limit: paginated ? 21 : 20, q: kind === 'schools' ? term : '' })
  const entries = useResource<DictionaryEntry[]>(typing ? null : path, admin)
  const busy = typing || entries.loading || entries.refreshing || !!entries.error
  const citiesById = new Map(cities.data?.map(city => [city.id, city.name]))
  const campusReady = schoolId && !cities.loading && !cities.error && !schools.error
  const rows = paginated ? entries.data?.slice(0, 20) : entries.data
  return (
    <>
      <AdminTitle title="学校与分类">
        {kind !== 'categories' && (
          <button
            className="button primary"
            disabled={busy || (kind === 'campuses' && !campusReady)}
            onClick={() => setEdit({ enabled: true })}
          >
            新增{dictionaries[kind]}
          </button>
        )}
      </AdminTitle>
      <Section className="list-panel">
        <div className="admin-filter">
          <Field label="字典">
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as DictionaryKind)
                setOffset(0)
                setEdit(undefined)
              }}
            >
              {Object.entries(dictionaries).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          {kind === 'campuses' && (
            <SchoolSelect
              entries={schools.data} value={school} onChange={setSchool}
              disabled={schools.loading || !!schools.error}
            />
          )}
          {kind === 'schools' && (
            <Field label="搜索学校">
              <input
                type="search"
                value={keyword}
                maxLength={50}
                onChange={(e) => {
                  setKeyword(e.target.value)
                  setOffset(0)
                }}
              />
            </Field>
          )}
        </div>
        <Failure
          error={entries.error || schools.error || cities.error}
          retry={() => {
            if (entries.error) entries.reload()
            if (schools.error) schools.reload()
            if (cities.error) cities.reload()
          }}
        />
        {(typing || entries.loading) && <Skeleton count={1} />}
        {path && !busy && entries.data?.length === 0 && <Empty title="暂无字典记录" />}
        {kind === 'campuses' && !school && <Empty title="请选择学校查看校区" />}
        {!!rows?.length && (
          <Table records="dictionary" caption={dictionaries[kind]} headings={['名称', ...(kind === 'campuses' ? ['归属城市'] : []), '状态', '操作']}>
            {rows.map((entry) => (
              <tr key={entry.id || entry.code}>
                <RecordCell field="name" label="名称">{entry.name}</RecordCell>
                {kind === 'campuses' && (
                  <RecordCell field="city" label="归属城市">
                    {citiesById.get(entry.city_id || '') || entry.city_id}
                  </RecordCell>
                )}
                <RecordCell field="status" label="状态">
                  <StatusBadge status={entry.enabled ? 'ACTIVE' : 'DISABLED'}>
                    {entry.enabled ? '已启用' : '已停用'}
                  </StatusBadge>
                </RecordCell>
                <td className="record-actions">
                  <button className="link-button accent" disabled={busy || (kind === 'campuses' && !campusReady)} onClick={() => setEdit(entry)}>
                    编辑
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        )}
        {paginated && <Pager offset={offset} hasNext={(entries.data?.length || 0) > 20} setOffset={setOffset} />}
      </Section>
      {edit && (
        <EditDictionary
          close={() => setEdit(undefined)}
          complete={() => {
            setEdit(undefined)
            entries.reload()
          }}
          entry={edit}
          kind={kind}
          school={schoolId}
          cities={cities.data || []}
        />
      )}
    </>
  )
}

function EditDictionary({
  kind,
  school,
  entry,
  cities,
  close,
  complete,
}: {
  kind: DictionaryKind
  school: string
  entry: DictionaryEntry
  cities: Entry[]
  close: () => void
  complete: () => void
}) {
  const [city, setCity] = useState(entry.city_id || '')
  const [confirmed, setConfirmed] = useState(false)
  const isCampus = kind === 'campuses'
  const changed = Boolean(isCampus && entry.id && city !== entry.city_id)
  const impact = useResource<{ active_identity_snapshots: number; recruitment_snapshots: number }>(
    changed ? '/campuses/' + entry.id + '/impact' : null,
    admin,
  )
  const action = useMutation(complete)
  const key = entry.id || entry.code
  return (
    <Modal title={(key ? '编辑' : '新增') + dictionaries[kind]} onClose={action.check ?? close} closeDisabled={action.busy}>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          if (changed && (!confirmed || impact.error || !impact.data || impact.refreshing)) return
          void action.run(async () => {
            const name = String(data.get('name') || '').trim()
            if (!name) throw new Error('名称不能只包含空格。')
            await admin.getJson('/' + kind + (key ? '/' + key : ''), {
              method: key ? 'PATCH' : 'POST',
              body: {
                name,
                enabled: data.has('enabled'),
                school_id: isCampus ? school : undefined,
                city_id: isCampus ? city : undefined,
                confirm_city_change: changed && confirmed,
              },
            })
            complete()
          })
        }}
      >
        <Field label="名称" required>
          <input name="name" disabled={action.disabled} defaultValue={entry.name} required maxLength={100} />
        </Field>
        {isCampus && (
          <Field label="归属城市" required>
            <select
              value={city} disabled={action.disabled}
              required
              onChange={(e) => {
                setCity(e.target.value)
                setConfirmed(false)
              }}
            >
              <option value="">选择城市</option>
              {cities.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <label className="check-label">
          <input name="enabled" type="checkbox" disabled={action.disabled} defaultChecked={entry.enabled} />
          启用
        </label>
        {changed && (
          <>
            <Failure error={impact.error} retry={impact.reload} />
            {impact.loading && <p>正在查询归属变更影响…</p>}
            {impact.data && (
              <label className="check-label">
                <input type="checkbox" disabled={action.disabled} checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                已确认影响范围：{impact.data.active_identity_snapshots} 条有效身份归属和{' '}
                {impact.data.recruitment_snapshots} 条招募历史归属。
              </label>
            )}
          </>
        )}
        <Failure error={action.error} check={action.check} />
        <button
          className="button primary"
          disabled={action.disabled || (changed && (!confirmed || !!impact.error || !impact.data || impact.refreshing))}
        >
          保存字典
        </button>
      </form>
    </Modal>
  )
}
