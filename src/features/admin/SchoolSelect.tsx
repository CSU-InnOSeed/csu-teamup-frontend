import { useState } from 'react'
import { query } from '../../shared/api'
import { useResource, useSearchTerm } from '../../shared/hooks'
import type { Entry } from '../../shared/model'
import { Empty, Failure, Skeleton } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Icon } from '../../shared/ui/Icon'
import { Modal } from '../../shared/ui/Modal'
import { Pager } from '../../shared/ui/Pager'
import { pageSize } from './listQuery'
import './school-select.css'

type Props = {
  entries: Entry[] | undefined
  value: Entry | undefined
  onChange: (entry: Entry | undefined) => void
  all?: boolean
  disabled: boolean
}

export function SchoolSelect({ entries = [], value, onChange, all, disabled }: Props) {
  const [open, setOpen] = useState(false)
  const outside = value && !entries.some(item => item.id === value.id)
  const options = outside ? [value, ...entries] : entries
  return (
    <>
      <Field label="学校">
        <select
          name="school_id" value={value?.id || ''} disabled={disabled}
          onChange={event => onChange(options.find(item => item.id === event.target.value))}
        >
          <option value="">{all ? '全部学校' : '选择学校'}</option>
          {options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </Field>
      {entries.length >= 50 && (
        <button type="button" className="button" disabled={disabled} onClick={() => setOpen(true)}>
          <Icon name="search" size={16} />查找学校
        </button>
      )}
      {open && (
        <SchoolSearch
          first={entries}
          close={() => setOpen(false)}
          choose={entry => { onChange(entry); setOpen(false) }}
        />
      )}
    </>
  )
}

function SchoolSearch({ first, choose, close }: {
  first: Entry[]
  choose: (entry: Entry) => void
  close: () => void
}) {
  const [keyword, setKeyword] = useState('')
  const [offset, setOffset] = useState(0)
  const term = useSearchTerm(keyword)
  const typing = keyword.trim() !== term
  const local = !term && !offset
  const matches = useResource<Entry[]>(local || typing ? null :
    query('/schools', { q: term, offset, limit: pageSize + 1 }))
  const rows = local ? first : matches.data || []
  const busy = typing || matches.loading
  return (
    <Modal title="查找学校" onClose={close} onKeyDown={event => {
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault()
    }}>
      <Field label="学校名称">
        <input
          type="search" value={keyword} maxLength={50} placeholder="输入学校全名或部分名称"
          onChange={event => { setKeyword(event.target.value); setOffset(0) }}
        />
      </Field>
      <Failure error={matches.error} retry={matches.reload} />
      {busy && <Skeleton count={1} />}
      {!busy && !matches.error && (
        <>
          {!rows.length && <Empty title="未找到匹配的学校" />}
          <div className="school-results">
            {rows.slice(0, pageSize).map(entry => (
              <button type="button" key={entry.id} onClick={() => choose(entry)}>
                {entry.name}<small>编号 {entry.id}</small>
              </button>
            ))}
          </div>
          <Pager offset={offset} setOffset={setOffset} hasNext={rows.length > pageSize} />
        </>
      )}
    </Modal>
  )
}
