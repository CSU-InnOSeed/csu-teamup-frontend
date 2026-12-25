import { categoryNames } from '../../shared/model'
import { Table } from './components'

type Distribution = { sample: number; median_seconds: number | null; p90_seconds: number | null }
export type Stats = {
  category: {
    category: string
    published: number
    eligible_7d: number
    grouped_7d: number
    cancelled: number
    no_response: number
    voluntary_exits: number
  }[]
  first_response: { APPLICATION: Distribution; DIRECT: Distribution }
  application_wait: Distribution
  verification_wait: Distribution
  pending_applications: { count: number; oldest_seconds: number | null }
  verification_decisions: { reviewed: number; rejected: number }
  contact_usage_7d: { eligible: number; used: number }
  application_acceptance_7d: { eligible: number; accepted: number }
  organizer_reuse_30d: { eligible: number; reused: number }
}

function duration(seconds: number | null) {
  if (seconds == null) return '—'
  if (seconds < 60) return Math.round(seconds) + ' 秒'
  if (seconds < 3600) return Math.round(seconds / 60) + ' 分钟'
  return (seconds / 3600).toFixed(1) + ' 小时'
}

export function BusinessStats({ stats }: { stats: Stats }) {
  const {
    contact_usage_7d: contact,
    application_acceptance_7d: applications,
    organizer_reuse_30d: organizers,
    verification_decisions: decisions,
    pending_applications: pending,
  } = stats
  if (!Array.isArray(stats.category) || !contact || !applications || !organizers || !decisions ||
      !pending || !stats.first_response?.APPLICATION || !stats.first_response.DIRECT ||
      !stats.application_wait || !stats.verification_wait) {
    return <p role="alert">招募统计数据不完整，请刷新重试。</p>
  }
  const ratios: [string, number, number][] = [
    ['7 日内查看或复制联系方式', contact.used, contact.eligible],
    ['7 日内申请通过', applications.accepted, applications.eligible],
    ['30 日内再次发起招募', organizers.reused, organizers.eligible],
    ['校园认证退回', decisions.rejected, decisions.reviewed],
  ]
  const times: [string, Distribution][] = [
    ['申请制首次响应', stats.first_response.APPLICATION],
    ['直接加入首次响应', stats.first_response.DIRECT],
    ['申请等待', stats.application_wait],
    ['校园认证审核', stats.verification_wait],
  ]
  return (
    <div className="business-stats stack">
      <h3>各类别招募数据</h3>
      {stats.category.length ? (
        <Table headings={['分类', '发布', '7 日成队 / 样本', '取消', '未获响应', '主动退出']}>
          {stats.category.map(item => (
            <tr key={item.category}>
              <td>{categoryNames[item.category] || item.category}</td>
              <td>{item.published}</td>
              <td>{item.eligible_7d ? `${item.grouped_7d} / ${item.eligible_7d}` : '无样本'}</td>
              <td>{item.cancelled}</td>
              <td>{item.no_response}</td>
              <td>{item.voluntary_exits}</td>
            </tr>
          ))}
        </Table>
      ) : <p className="muted">暂无招募记录</p>}
      <h3>转化情况</h3>
      <Table headings={['指标', '数量 / 样本', '比例']}>
        {ratios.map(([label, value, sample]) => (
          <tr key={label}>
            <td>{label}</td>
            <td>{value} / {sample}</td>
            <td>{sample ? (value * 100 / sample).toFixed(1) + '%' : '无样本'}</td>
          </tr>
        ))}
      </Table>
      <h3>处理时长</h3>
      <Table headings={['指标', '中位数', 'P90', '样本数']}>
        {times.map(([label, distribution]) => (
          <tr key={label}>
            <td>{label}</td>
            <td>{duration(distribution.median_seconds)}</td>
            <td>{duration(distribution.p90_seconds)}</td>
            <td>{distribution.sample}</td>
          </tr>
        ))}
      </Table>
      <p className="muted">
        待处理加入申请 {pending.count} 条
        {pending.count > 0 && `，最长等待 ${duration(pending.oldest_seconds)}`}。
      </p>
    </div>
  )
}
