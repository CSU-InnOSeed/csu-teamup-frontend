import { useState } from 'react'
import { Link } from 'react-router'
import { admin, ApiError, type Api } from '../../shared/api'
import { useResource } from '../../shared/hooks'
import { Failure, Skeleton } from '../../shared/ui/Feedback'
import { Icon } from '../../shared/ui/Icon'
import { Section } from '../../shared/ui/Layout'
import { AdminTitle } from './components'
import { BusinessStats, type Stats } from './BusinessStats'
import { UserSummary, UserTrend, type UserStats } from './UserGrowth'
import { Weekly } from './Weekly'
import './overview.css'

const queues = [
  ['pending_verifications', '待审认证', 'shield', 'verification-requests?status=PENDING'],
  ['open_reports', '未结举报', 'flag', 'reports?status=UNRESOLVED'],
  ['open_feedback', '待处理反馈', 'message', 'feedback?status=OPEN'],
  ['deletion_requests', '待注销账号', 'user', 'users?status=DELETION_PENDING'],
  ['asset_cleanup_failures', '附件清理失败', 'trash', 'jobs'],
] as const

type Counts = Partial<Record<typeof queues[number][0] | 'overdue_verifications' | 'active_recruitments', number>>
const updatedTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
})

async function loadUsers(api: Api, path: string, signal: AbortSignal) {
  const users = await api.getJson<UserStats>(path, { signal })
  const periods = [users?.today, users?.last_7d, users?.last_30d]
  const counts = [users?.total, users?.verified, ...periods.flatMap(p => [p?.count, p?.previous])]
  const validCount = (n: number) => Number.isSafeInteger(n) && n >= 0
  if (
    !Number.isFinite(Date.parse(users?.as_of)) || !counts.every(validCount) ||
    !Array.isArray(users?.daily) || users.daily.length !== 30 ||
    users.daily.some(day => !validCount(day?.count) || typeof day.date !== 'string')
  ) {
    throw new Error('用户统计数据不完整，请稍后重试。')
  }
  return users
}

function WorkQueue({ counts }: { counts: Counts }) {
  const overdue = counts.overdue_verifications
  return (
    <Section className="work-queue" title="运营待办">
      {queues.map(([key, label, icon, path]) => (
        <Link key={key} to={'/admin/' + path}>
          <Icon name={icon} size={18} />
          <span>{label}</span>
          {key === 'pending_verifications' && overdue != null && overdue > 0 && (
            <small className="overdue-count">超 24 小时 {overdue} 条</small>
          )}
          <strong className={key === 'asset_cleanup_failures' && counts[key] ? 'cleanup-alert' : ''}>
            {counts[key]?.toLocaleString('zh-CN') ?? '—'}
          </strong>
          <Icon name="chevron" size={16} />
        </Link>
      ))}
    </Section>
  )
}

export function Overview() {
  const [explain, setExplain] = useState(false)
  const [details, setDetails] = useState(false)
  const users = useResource('/stats/users', admin, 60000, loadUsers)
  const counts = useResource<Counts>('/overview', admin, 30000)
  const stats = useResource<Stats>(details ? '/stats' : null, admin)
  const refreshing = users.refreshing || counts.refreshing || stats.refreshing
  const loading = users.loading || counts.loading || stats.loading
  function refresh() {
    users.reload()
    counts.reload()
    if (details) stats.reload()
  }
  const userError = users.error instanceof ApiError && users.error.status === 404
    ? new Error('当前服务暂未提供用户统计。更新后端后请重试。')
    : users.error
  return (
    <div className="overview stack">
      <AdminTitle title="工作概览">
        <div className="overview-actions">
          {users.data && (
            <small>
              {users.error ? '上次更新' : '更新于'}{' '}
              <time dateTime={users.data.as_of}>{updatedTime.format(new Date(users.data.as_of))}</time> · 北京时间
            </small>
          )}
          <button className="link-button" aria-expanded={explain} onClick={() => setExplain(!explain)}>
            <Icon name="help" size={16} />统计口径
          </button>
          <button
            className="button overview-refresh"
            disabled={loading || refreshing}
            onClick={refresh}
          >
            <Icon name="refresh" size={16} />{refreshing ? '刷新中' : '刷新'}
          </button>
        </div>
      </AdminTitle>
      {explain && (
        <Section className="overview-rules">
          <p><b>当前用户</b>包括正常、禁用和待注销的学生账号。有效认证要求账号正常且校园认证仍在有效期内。</p>
          <p><b>新增用户</b>按注册时间计数，之后注销不扣减。所有用户指标都排除测试账号和管理员。</p>
          <p><b>同期比较</b>按北京时间计算，近 7 天和近 30 天都含今天。对比区间分别前移 1、7 或 30 天，截止到同一时刻。</p>
        </Section>
      )}
      <Failure error={userError} retry={users.reload} />
      {users.loading && <Skeleton count={1} />}
      {users.data && <UserSummary users={users.data} />}
      <Failure error={counts.error} retry={counts.reload} />
      <div className="overview-middle">
        {users.data && <UserTrend daily={users.data.daily} />}
        {counts.loading && <Skeleton count={1} />}
        {counts.data && <WorkQueue counts={counts.data} />}
      </div>
      <Section className="overview-report">
        <div className="spread">
          <div>
            <h2>招募与转化</h2>
            <p>当前可加入招募 <strong>{counts.data?.active_recruitments?.toLocaleString('zh-CN') ?? '—'}</strong> 条</p>
          </div>
          <button className="link-button accent" aria-expanded={details} onClick={() => setDetails(!details)}>
            {details ? '收起明细' : '查看明细'}
          </button>
        </div>
        <Failure error={stats.error} retry={stats.reload} />
        {stats.loading && <Skeleton count={1} />}
        {stats.data && <BusinessStats stats={stats.data} />}
      </Section>
      <Weekly />
    </div>
  )
}
