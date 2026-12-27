import { verificationReason } from '../../shared/errorMessages'
import { type FormEvent, useState } from 'react'
import { useParams } from 'react-router'
import { verificationStatusNames } from '../../shared/model'
import { Failure } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Section } from '../../shared/ui/Layout'
import { PhotoGallery } from '../../shared/ui/Media'
import { Modal } from '../../shared/ui/Modal'
import { When } from '../../shared/ui/When'
import { AdminTitle, BackToList, StatusBadge } from './components'
import { ReviewResult } from './ReviewResult'
import { useReview } from './useReview'
import './verification.css'

type ReviewData = {
  current_identity?: boolean
  applicant_nickname?: string
  school_name?: string
  campus_name?: string
  verification: {
    id: string
    user_id: string
    status: string
    version: number
    reason?: string
    review_by?: string
    created_at: string
    card_expires_at?: string
  }
  document: { name: string; student_no: string; note: string }
  asset_ids: string[]
}

const shanghaiDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' })
const endOfDay = (date: string) => new Date(date + 'T23:59:59+08:00').toISOString()
const cardActions = { keep: '保留原值', set: '更正日期', clear: '清空日期' }
type CardAction = keyof typeof cardActions

export function VerificationReview() {
  const { id } = useParams()
  const base = '/verification-requests/' + id
  const source = useReview<ReviewData>(base, item => item.verification.status)
  const { action, data } = source
  const [decision, setDecision] = useState<'approve' | 'reject' | 'revoke'>()
  const [draft, setDraft] = useState<{ decision: typeof decision; reason: string }>()
  const [cardAction, setCardAction] = useState<CardAction>('keep')
  const now = new Date()
  const today = shanghaiDate.format(now)
  const card = data?.verification.card_expires_at
  const invalidCard = !!card && !Number.isFinite(Date.parse(card))
  const cardDate = invalidCard ? '日期无效' : card ? shanghaiDate.format(new Date(card)) : '未填写'
  const expired = !!card && Date.parse(card) <= now.getTime()
  const expiry = (
    <span className={expired || invalidCard ? 'card-expiry-warning' : undefined}>
      {cardDate}{expired && ' · 已过期'}
    </span>
  )
  const correcting = decision === 'approve' && cardAction !== 'keep'
  const needsReason = decision !== 'approve' || correcting
  const blocked = decision === 'approve' && (expired || invalidCard) && !correcting
  const submitLabel = !correcting ? '确认提交' : cardAction === 'clear' ? '清空日期并通过' : '更正并通过'

  function choose(value: NonNullable<typeof decision>) {
    action.clear()
    setCardAction('keep')
    setDecision(value)
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (blocked || !decision || !data || source.blocked) return
    if (decision === 'revoke' && data.current_identity !== true) return
    const form = new FormData(e.currentTarget)
    const until = String(form.get('valid_until') || '')
    void action.run(async () => {
      const reason = String(form.get('reason') || '').trim()
      if (needsReason && !reason) {
        throw new Error(correcting ? '请填写更正原因，不能只输入空格。' : '请填写处理说明，不能只输入空格。')
      }
      const corrected = String(form.get('corrected_card_expires_at') || '')
      const currentDay = shanghaiDate.format(new Date())
      if (decision === 'approve' && !correcting && card && Date.parse(card) <= Date.now()) {
        throw new Error('证件已经过期，请重新核对。')
      }
      if (until && until < currentDay) throw new Error('认证有效期不能早于今天。')
      if (correcting && cardAction === 'set' && (!corrected || corrected < currentDay || corrected === cardDate)) {
        throw new Error('请选择不同于原值的证件到期日期，日期不能早于今天。')
      }
      const saved = await source.submit(
        decision === 'revoke'
          ? '/users/' + data.verification.user_id + '/revoke-verification'
          : base + '/' + decision,
        decision === 'revoke' ? { verification_id: data.verification.id, reason } : {
          version: data.verification.version,
          reason,
          valid_until: until ? endOfDay(until) : undefined,
          corrected_card_expires_at: correcting && cardAction === 'set' ? endOfDay(corrected) : undefined,
          clear_card_expiry: correcting && cardAction === 'clear' ? true : undefined,
        },
        decision === 'approve' ? '已通过校园认证。' : decision === 'reject' ? '已退回认证材料。' : '已撤销用户认证。',
        decision !== 'revoke',
      )
      setDraft(saved ? undefined : { decision, reason })
      setDecision(undefined)
    })
  }
  return (
    <>
      <AdminTitle title="校园认证审核">
        <BackToList />
      </AdminTitle>
      <ReviewResult kind="verification-requests" {...source.result} />
      {data && (
        <Section className="verification">
          <div className="verification-heading spread wrap">
            <h2>申请单 {data.verification.id}</h2>
            <StatusBadge status={data.verification.status}>
              {verificationStatusNames[data.verification.status] || data.verification.status}
            </StatusBadge>
          </div>
          <dl className="verification-facts">
            <div><dt>申请人昵称</dt><dd>{data.applicant_nickname || '—'}</dd></div>
            <div><dt>学校</dt><dd>{data.school_name || '—'}</dd></div>
            <div><dt>校区</dt><dd>{data.campus_name || '—'}</dd></div>
            <div><dt>真实姓名</dt><dd>{data.document?.name || '—'}</dd></div>
            <div><dt>学号</dt><dd>{data.document?.student_no || '—'}</dd></div>
            <div><dt>证件到期日期</dt><dd>{expiry}</dd></div>
            <div><dt>提交时间</dt><dd><When date={data.verification.created_at} full /></dd></div>
            <div><dt>处理期限</dt><dd>{data.verification.review_by ? <When date={data.verification.review_by} full /> : '—'}</dd></div>
            {data.document?.note && <div><dt>补充说明</dt><dd className="article">{data.document.note}</dd></div>}
            {data.verification.reason && <div><dt>处理原因</dt><dd>{verificationReason(data.verification.reason)}</dd></div>}
          </dl>
          <section className="verification-materials" id="document" aria-label="认证材料">
            <div className="spread">
              <h2>认证材料</h2>
              {!!data.asset_ids?.length && <small>{data.asset_ids.length} 张 · 点击放大</small>}
            </div>
            {data.asset_ids?.length ? (
              <PhotoGallery base={base} assets={data.asset_ids} alt="带水印的认证材料" />
            ) : <p className="muted">暂无可查看的材料</p>}
          </section>
          <div className="verification-actions inline wrap">
            {data.verification.status === 'PENDING' && (
              <>
                <button className="button primary" disabled={source.blocked} onClick={() => choose('approve')}>
                  通过审核
                </button>
                <button className="button danger" disabled={source.blocked} onClick={() => choose('reject')}>
                  退回材料
                </button>
              </>
            )}
            {data.verification.status === 'APPROVED' && (data.current_identity === false ? (
              <p className="muted">这是历史认证记录。请打开当前认证对应的申请单进行操作。</p>
            ) : (
              <>
                <button
                  className="button danger"
                  disabled={source.blocked || data.current_identity !== true}
                  onClick={() => choose('revoke')}
                >
                  撤销用户认证
                </button>
                {data.current_identity == null && <small>当前服务无法核对认证来源，已暂停撤销操作。</small>}
              </>
            ))}
          </div>
        </Section>
      )}
      {decision && (
        <Modal
          title={
            decision === 'approve' ? '确认通过审核' : decision === 'reject' ? '退回认证材料' : '撤销用户认证'
          }
          closeDisabled={action.busy}
          onClose={() => setDecision(undefined)}
        >
          <form className="form-grid" onSubmit={submit}>
            <p>申请单 {id} · {data?.applicant_nickname || data?.document?.name}</p>
            {decision === 'revoke' && <p>将撤销该用户当前的校园认证，并暂停其发起的招募。请核对用户和原因。</p>}
            {decision === 'approve' && (
              <>
                <fieldset className="review-card-expiry" disabled={action.busy}>
                  <legend>证件到期日期 {expiry}</legend>
                  <div className="expiry-options">
                    {(Object.keys(cardActions) as CardAction[]).map(value => {
                      if ((value === 'clear' && !card) || (value === 'keep' && expired)) return null
                      return (
                        <label key={value}>
                          <input
                            type="radio"
                            name="card_action"
                            value={value}
                            checked={cardAction === value}
                            onChange={() => {
                              setCardAction(value)
                              action.clear()
                            }}
                          />
                          {cardActions[value]}
                        </label>
                      )
                    })}
                  </div>
                  {cardAction === 'set' && (
                    <Field label="更正后的证件到期日期" required>
                      <input type="date" name="corrected_card_expires_at" min={today} required />
                    </Field>
                  )}
                  {blocked && <small>请核对材料。日期填错时可更正，证件未注明到期日时可清空。证件确已过期请退回材料。</small>}
                  {cardAction === 'clear' && <small>仅在核实证件未注明到期日期后清空。</small>}
                </fieldset>
                <Field label="认证有效期至（选填）">
                  <input type="date" name="valid_until" min={today} disabled={action.busy} />
                  <small>
                    {cardAction === 'clear' || (!card && cardAction === 'keep')
                      ? '留空使用系统认证期限，填写日期只能缩短期限。'
                      : '认证期限不能超过系统期限或证件到期日期。'}
                  </small>
                </Field>
              </>
            )}
            <Field label={correcting ? '更正原因' : '处理说明'} required={needsReason}>
              <textarea
                name="reason" rows={3} maxLength={300} required={needsReason} disabled={action.busy}
                defaultValue={draft?.decision === decision ? draft.reason : ''}
              />
            </Field>
            <Failure error={action.error} />
            <button className={'button ' + (decision === 'approve' ? 'primary' : 'danger')} disabled={action.busy || blocked}>
              {action.busy ? '提交中…' : submitLabel}
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}
