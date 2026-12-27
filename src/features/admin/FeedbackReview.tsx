import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { Failure } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Section } from '../../shared/ui/Layout'
import { FeedbackContent, type FeedbackDetail } from '../feedback/FeedbackContent'
import { AdminTitle } from './components'
import { ReviewResult } from './ReviewResult'
import { useReview } from './useReview'

export function FeedbackReview() {
  const { id } = useParams()
  const { search } = useLocation()
  const path = '/feedback/' + id
  const state = useReview<FeedbackDetail>(path, item => item.status)
  const [reply, setReply] = useState('')
  const { action } = state
  return (
    <>
      <AdminTitle title="反馈详情">
        <Link className="button" to={{ pathname: '/admin/feedback', search }}>返回列表</Link>
      </AdminTitle>
      <ReviewResult kind="feedback" {...state.result} />
      {state.data && (
        <>
          <FeedbackContent item={state.data} />
          {state.data.status === 'OPEN' && !state.result.receipt && (
            <Section>
              <form className="form-grid" onSubmit={(e) => {
                e.preventDefault()
                if (!reply.trim() || state.blocked) return
                void action.run(async () => {
                  const saved = await state.submit(
                    path + '/resolve', { resolution: reply.trim() }, '回复已发送，用户将收到站内消息。',
                  )
                  if (saved) setReply('')
                })
              }}>
                <Field label="回复用户" required>
                  <textarea rows={4} maxLength={500} disabled={state.blocked} required value={reply}
                    placeholder="说明处理结果或给出建议，最多 500 字" onChange={(e) => setReply(e.target.value)} />
                </Field>
                <Failure error={action.error} />
                <div className="spread wrap">
                  <button className="button primary" disabled={state.blocked || !reply.trim()}>
                    {action.busy ? '发送中…' : '回复并标记已处理'}
                  </button>
                  <small>{reply.length} / 500</small>
                </div>
              </form>
            </Section>
          )}
        </>
      )}
    </>
  )
}
