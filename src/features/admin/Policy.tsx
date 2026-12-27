import { useState } from 'react'
import { admin, needsRecheck } from '../../shared/api'
import { useMutation, useResource } from '../../shared/hooks'
import { Failure, Skeleton } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Section } from '../../shared/ui/Layout'
import { AdminTitle } from './components'
import { ReviewChannels } from './ReviewChannels'

type PolicyData = {
  version: number
  verification_months: number
  review_timeout_days: number
  max_capacity: number
  review_hours: string
  appeal_help: string
}
const labels: Record<keyof Omit<PolicyData, 'version'>, string> = {
  verification_months: '认证有效月数', review_timeout_days: '审核超时天数', max_capacity: '队伍默认容量上限',
  review_hours: '审核时段', appeal_help: '申诉帮助',
}

export function Policy() {
  const state = useResource<PolicyData>('/policy', admin)
  const action = useMutation(state.reload)
  const [draft, setDraft] = useState<PolicyData>()
  const disabled = action.disabled || state.refreshing || !!state.error
  const [done, setDone] = useState(false)
  const data = state.data
  const differences = draft && data && !action.error && !state.refreshing && !state.error
    ? (Object.keys(labels) as (keyof typeof labels)[]).filter(key => data[key] !== draft[key])
    : []
  return (
    <>
      <AdminTitle title="运营配置" />
      <ReviewChannels />
      <Failure error={state.error} retry={state.reload} />
      {state.loading && <Skeleton />}
      {data && (
        <Section className="policy-form" title="认证与招募规则">
          {draft && differences.length > 0 && (
            <details className="policy-draft" open>
              <summary>上次提交与最新配置不同，已保留待核对的输入</summary>
              <dl>
                {differences.map(key => (
                  <div key={key} className="data-line">
                    <dt>{labels[key]}</dt><dd className="article">{draft[key]}</dd>
                  </div>
                ))}
              </dl>
              <button className="link-button" type="button" onClick={() => setDraft(undefined)}>收起并清除这份输入</button>
            </details>
          )}
          <form
            className="form-grid"
            key={data.version}
            onChange={() => { setDone(false); if (!action.check) action.clear() }}
            onSubmit={(e) => {
              e.preventDefault()
              if (disabled) return
              const form = new FormData(e.currentTarget)
              const input: PolicyData = {
                version: data.version,
                verification_months: Number(form.get('verification_months')),
                review_timeout_days: Number(form.get('review_timeout_days')),
                max_capacity: Number(form.get('max_capacity')),
                review_hours: String(form.get('review_hours') || '').trim(),
                appeal_help: String(form.get('appeal_help') || '').trim(),
              }
              setDone(false)
              void action.run(async () => {
                if (!input.review_hours || !input.appeal_help) throw new Error('审核时段和申诉帮助不能只包含空格。')
                try {
                  await admin.getJson('/policy', { method: 'PUT', body: input })
                } catch (error) {
                  if (needsRecheck(error)) setDraft(input)
                  throw error
                }
                setDraft(undefined)
                setDone(true)
                state.reload()
              })
            }}
          >
            <p className="muted">当前版本 {data.version}。认证期限、审核时限和容量变更用于之后创建的记录。</p>
            <fieldset className="form-grid" disabled={disabled}>
              <div className="columns">
                <Field label="认证有效月数" required>
                  <input
                    type="number"
                    name="verification_months"
                    required
                    min={1}
                    max={24}
                    defaultValue={data.verification_months}
                  />
                </Field>
                <Field label="审核超时天数" required>
                  <input
                    type="number"
                    name="review_timeout_days"
                    required
                    min={1}
                    max={30}
                    defaultValue={data.review_timeout_days}
                  />
                </Field>
              </div>
              <Field label="队伍默认容量上限" required>
                <input
                  type="number"
                  name="max_capacity"
                  required
                  min={2}
                  max={100}
                  defaultValue={data.max_capacity}
                />
              </Field>
              <Field label="审核时段" required>
                <input name="review_hours" maxLength={200} required defaultValue={data.review_hours} />
              </Field>
              <Field label="申诉帮助" required>
                <textarea
                  name="appeal_help"
                  maxLength={1000}
                  rows={4}
                  required
                  defaultValue={data.appeal_help}
                />
              </Field>
            </fieldset>
            <Failure error={action.error} check={action.check} />
            {done && (
              <p className="banner" role="status">
                运营配置已保存。
              </p>
            )}
            <button className="button primary" disabled={disabled}>
              {action.busy ? '保存中…' : '保存配置'}
            </button>
          </form>
        </Section>
      )}
    </>
  )
}
