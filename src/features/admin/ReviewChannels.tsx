import { useEffect, useState } from 'react'
import { ApiError, admin } from '../../shared/api'
import { useAction, useResource } from '../../shared/hooks'
import { Failure, Skeleton } from '../../shared/ui/Feedback'
import { Section } from '../../shared/ui/Layout'

type ReviewSettings = {
  enabled: boolean
  recipient_count: number
  version: number
  qq_enabled?: boolean
  qq_configured?: boolean
  qq_state?: string
  qq_expires_at?: string
  qq_delivery?: string
}
type Binding = { command: string; version: number }
const settingsPath = '/policy/verification-mail'
const qqPath = '/policy/verification-qq'
const problems: Record<string, string> = {
  expired: '绑定已过期，请重新开始。',
  qq_access_failed: '未能获取 QQ 访问令牌，请检查服务器网络、AppID 和 AppSecret。',
  qq_gateway_failed: '获取 QQ 网关失败，请检查服务器出口 IP 白名单及接口访问权限。',
  qq_gateway_address: 'QQ 返回的网关地址未通过安全校验，请检查后端网关配置。',
  qq_dial_failed: '无法连接 QQ 消息网关，请检查服务器到网关的 WebSocket 和 TLS 连接。',
  qq_intent_denied: 'QQ 拒绝订阅事件（4014），请检查群聊和群内 @ 机器人事件权限。',
  connection_failed: 'QQ 事件连接中断，请检查机器人权限及服务器网络后重新绑定。',
  permission_denied: '上次群消息被拒绝，未记录具体错误码。请重新绑定以获取最新原因。',
  qq_denied_40034101: 'QQ 未识别到机器人在目标群内（40034101），请核对群成员和当前绑定的机器人。',
  qq_denied_40034102: 'QQ 返回主动消息推送已关闭（40034102），请检查该机器人的推送设置。',
  qq_denied_40034105: 'QQ 未检测到群主授权主动发言（40034105），请群主从目标群进入机器人资料卡核对。',
  qq_denied_40054002: '机器人被单独禁言（40054002），请群管理员解除机器人的禁言后再绑定。',
  qq_denied_40054003: 'QQ 返回机器人不在群内（40054003），请确认群里的机器人与后台配置一致。',
  qq_denied_40054008: '群聊处于禁言状态（40054008），请在群禁言结束后重试。',
  test_failed: '无法确认测试消息送达。请检查机器人权限，稍后重新绑定。',
  quiet: 'QQ 暂停接收主动消息，请在北京时间 06:00 后重试。',
}
const delivery: Record<string, string> = {
  sent: '上次群提醒已发送',
  retry: '上次群提醒待重试',
  fallback: '上次群提醒未确认，已安排备用邮件',
  failed: '上次群提醒失败，未能安排备用邮件',
}

function SetupGuide() {
  return (
    <details className="qq-guide">
      <summary>如何接入现有 QQ 群</summary>
      <ol>
        <li>在 <a href="https://q.qq.com/" target="_blank" rel="noreferrer">QQ 开放平台</a> 创建机器人，开通群聊和群内 @ 机器人事件权限。</li>
        <li>将机器人加入管理群，请群主在机器人资料卡中开启「机器人主动在群聊内发言」。</li>
        <li>将 AppID 和 AppSecret 写入服务器私有配置的 <code>qq_bot</code>，重启后端。请勿将密钥发到群里。</li>
        <li>在这里开始绑定，按提示到群中 @ 机器人，收到测试消息后输入确认码。</li>
      </ol>
    </details>
  )
}

export function ReviewChannels() {
  const [binding, setBinding] = useState<Binding>()
  const [restore, setRestore] = useState(false)
  const state = useResource<ReviewSettings>(settingsPath, admin, 60000)
  const action = useAction()
  const data = state.data
  const phase = data?.qq_state ?? ''
  const waiting = ['connecting', 'waiting', 'testing'].includes(phase)
  const { reload, refreshing } = state
  useEffect(() => {
    if (!waiting || refreshing || state.error) return
    const timer = window.setTimeout(reload, 2000)
    return () => window.clearTimeout(timer)
  }, [waiting, refreshing, reload, state.error])
  if (!data) return (
    <Section>
      {state.loading && <Skeleton />}
      <Failure error={state.error} retry={state.reload} />
    </Section>
  )

  const busy = action.busy || state.refreshing || !!state.error
  const count = data.recipient_count
  const active = !!data.qq_enabled
  const current = data.version === binding?.version
  const expires = data.qq_expires_at && new Date(data.qq_expires_at).toLocaleTimeString('zh-CN', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Shanghai',
  })
  function change(path: string, body: Record<string, unknown>) {
    void action.run(async () => {
      try {
        const result = await admin.getJson<Binding | ReviewSettings>(path, {
          method: path === settingsPath ? 'PUT' : 'POST',
          body: { version: data?.version, ...body },
        })
        setBinding('command' in result ? result : undefined)
        setRestore(false)
      } finally {
        state.reload()
      }
    })
  }

  return (
    <Section className="review-mail">
      <div className="review-mail-row">
        <h2 id="review-mail-label">校园认证审核邮件</h2>
        {active ? (
          <span className="qq-tag">{count ? '仅作备用' : '未配置'}</span>
        ) : (
          <button
            type="button"
            role="switch"
            aria-labelledby="review-mail-label"
            aria-describedby="review-mail-help"
            aria-checked={data.enabled}
            disabled={busy || waiting || phase === 'confirm'}
            onClick={() => change(settingsPath, { enabled: !data.enabled })}
          >
            <span>{data.enabled ? '已开启' : '已关闭'}</span>
            <span className="review-mail-track" aria-hidden="true" />
          </button>
        )}
      </div>
      <p className="muted" id="review-mail-help">
        {active
          ? count ? '群提醒失败时，每批仅通知第一个审核邮箱。' : '未配置审核邮箱，群提醒失败时没有备用通知。'
          : count ? `开启后，每份申请分别通知 ${count} 个审核邮箱。关闭时取消待发邮件，重新开启不补发。` : '尚未配置审核邮箱，开启后也无法发送。'}
        验证码和审核结果邮件不受影响。
      </p>
      {data.qq_configured !== undefined && (
        <div className="review-qq">
          <div className="review-mail-row">
            <h2>QQ 群提醒</h2>
            <span className={`qq-tag ${active && phase === 'active' ? 'on' : ''}`}>
              {active ? phase === 'unavailable' ? '配置异常' : '已启用' :
                !data.qq_configured ? '待配置' : phase === 'confirm' ? '待确认' : waiting ? '绑定中' : '未绑定'}
            </span>
          </div>
          <p className="muted">首批及时提醒，之后 5 分钟内的申请合并发送。凌晨申请在 06:00 汇总，只统计仍待审核的申请。群内不展示学生信息。</p>
          {active ? (
            <>
              {phase === 'unavailable' && <p role="alert">机器人配置缺失或已更换，请恢复原配置或切回邮件后重新绑定。</p>}
              {data.qq_delivery && <p className="qq-result" role="status">{delivery[data.qq_delivery]}</p>}
              {restore && <p>确认后将解除群绑定并取消待发群提醒。{count ? `后续新申请将通知 ${count} 个邮箱。` : '当前没有可用的审核邮箱。'}</p>}
              <div className="qq-actions">
                {restore ? (
                  <>
                    <button className="button" disabled={busy} onClick={() => setRestore(false)}>取消</button>
                    <button className="button primary" disabled={busy} onClick={() => change(settingsPath, { enabled: count > 0 })}>
                      {count ? '确认切回邮件' : '确认关闭提醒'}
                    </button>
                  </>
                ) : <button className="button" disabled={busy} onClick={() => setRestore(true)}>{count ? '切回审核邮件' : '解除群绑定'}</button>}
              </div>
            </>
          ) : (
            <>
              <SetupGuide />
              {data.qq_configured && (
                <div className="qq-binding" aria-live="polite">
                  {problems[phase] && <p role="alert">{problems[phase]}</p>}
                  {phase === 'connecting' && <p>正在连接 QQ，请稍候…</p>}
                  {phase === 'testing' && <p>已收到绑定指令，正在向该群发送测试消息…</p>}
                  {phase === 'waiting' && (current ? (
                    <>
                      <p>请在北京时间 {expires} 前到管理群，@ 机器人后发送以下指令。</p>
                      <code className="qq-command">{binding.command}</code>
                    </>
                  ) : <p>等待群内指令中。如果已离开原页面，可取消后重新绑定。</p>)}
                  {phase === 'confirm' && (
                    <form onSubmit={event => {
                      event.preventDefault()
                      change(qqPath + '/activate', { code: new FormData(event.currentTarget).get('code') })
                    }}>
                      <label htmlFor="qq-code">输入管理群收到的 6 位确认码，截止北京时间 {expires}</label>
                      <div className="qq-actions">
                        <input id="qq-code" name="code" required minLength={6} maxLength={6} pattern="[a-zA-Z0-9]{6}" autoComplete="off" />
                        <button className="button primary" disabled={busy}>启用群提醒并暂停群发邮件</button>
                      </div>
                    </form>
                  )}
                  {waiting || phase === 'confirm' ? (
                    <button className="button" disabled={busy} onClick={() => change(settingsPath, { enabled: data.enabled })}>取消绑定</button>
                  ) : (
                    <>
                      <p>匹配到群内指令后会发一条测试消息。确认前保留当前通知方式。</p>
                      <button className="button primary" disabled={busy} onClick={() => change(qqPath + '/bind', {})}>开始绑定 QQ 群</button>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
      <Failure error={state.error} retry={state.reload} />
      {action.error instanceof ApiError && action.error.status === 409
        ? <p role="alert">其他管理员已修改通知方式，请核对最新状态。</p>
        : <Failure error={action.error} />}
    </Section>
  )
}
