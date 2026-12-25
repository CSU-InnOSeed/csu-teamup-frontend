import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../shared/ui/Icon'

type Period = { count: number; previous: number }
type Day = { date: string; count: number }
export type UserStats = {
  as_of: string
  total: number
  verified: number
  today: Period
  last_7d: Period
  last_30d: Period
  daily: Day[]
}

const format = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 })
const dateLabel = (date: string) => date.slice(5).replace('-', '/')

function NewUsers({ days, period }: { days: number; period: Period }) {
  const diff = period.count - period.previous
  return (
    <div>
      <dt>{days === 1 ? '今日新增' : `近 ${days} 天新增`}</dt>
      <dd>{format.format(period.count)}</dd>
      <dd className="user-note">
        {days === 1 ? '较昨日同期' : `较前 ${days} 天同期`}{' '}
        <span className={diff > 0 ? 'increase' : diff < 0 ? 'decrease' : ''}>
          {diff === 0 ? '持平' : (diff > 0 ? '+' : '') + format.format(diff) + ' 人'}
        </span>
      </dd>
    </div>
  )
}

export function UserSummary({ users }: { users: UserStats }) {
  return (
    <section className="panel user-summary" aria-label="用户概况">
      <dl>
        <div>
          <dt>
            <Link to="/admin/users?status=CURRENT">当前用户总数 <Icon name="chevron" size={16} /></Link>
          </dt>
          <dd>{format.format(users.total)}</dd>
          <dd className="user-note">有效认证 {format.format(users.verified)} 人</dd>
        </div>
        <NewUsers days={1} period={users.today} />
        <NewUsers days={7} period={users.last_7d} />
        <NewUsers days={30} period={users.last_30d} />
      </dl>
    </section>
  )
}

// Pick a readable integer scale with at most four intervals, including for 1–3 users.
function chartScale(max: number) {
  const step = Math.max(1, Math.ceil(max / 4))
  const base = 10 ** Math.floor(Math.log10(step))
  const interval = [1, 2, 2.5, 5, 10].map(n => n * base).find(n => n >= step)!
  const ticks = Math.ceil(max / interval)
  return { limit: ticks * interval, labels: Array.from({ length: ticks + 1 }, (_, i) => i * interval) }
}

function DailyBars({ days }: { days: Day[] }) {
  const [cursor, setCursor] = useState<number | null>(null)
  const last = days.length - 1
  const index = cursor ?? last
  const selected = days[index]
  const max = Math.max(...days.map(day => day.count))
  const total = days.reduce((n, day) => n + day.count, 0)
  const { labels, limit } = chartScale(max)
  function selectDay(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const position = Math.floor(((event.clientX - left) / width) * days.length)
    setCursor(Math.max(0, Math.min(last, position)))
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const targets: Record<string, number> = {
      ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1,
      Home: 0, End: last,
    }
    if (!Object.hasOwn(targets, event.key)) return
    event.preventDefault()
    setCursor(Math.min(last, Math.max(0, targets[event.key])))
  }
  return (
    <>
      <div className="trend-caption spread wrap">
        <span>{dateLabel(days[0].date)} – {dateLabel(days[last].date)} · 日均 {format.format(total / days.length)} 人</span>
        <strong>{index === last ? '今天' : dateLabel(selected.date)} 新增 {format.format(selected.count)} 人</strong>
      </div>
      {max === 0 ? (
        <p className="trend-empty">近 {days.length} 天暂无新增用户</p>
      ) : (
        <div className="trend-plot">
          <div className="trend-axis" aria-hidden="true">
            {labels.toReversed().map(label => <span key={label}>{format.format(label)}</span>)}
          </div>
          <div
            className={max >= 1000 ? 'trend-bars large-values' : 'trend-bars'}
            role="slider"
            tabIndex={0}
            aria-label="按日期查看新增人数"
            aria-valuemin={1}
            aria-valuemax={days.length}
            aria-valuenow={index + 1}
            aria-valuetext={`${selected.date} 新增 ${selected.count} 人`}
            onPointerDown={selectDay}
            onPointerMove={selectDay}
            onPointerLeave={event => { if (event.pointerType === 'mouse') setCursor(null) }}
            onKeyDown={navigate}
            onBlur={() => setCursor(null)}
          >
            {labels.map(label => (
              <span key={label} className="trend-line" style={{ bottom: label / limit * 100 + '%' }} />
            ))}
            {days.map((day, i) => (
              <div key={day.date} className={i === index ? 'trend-day selected' : 'trend-day'}>
                <div className="trend-bar" style={{ height: day.count / limit * 100 + '%' }}>
                  {days.length === 7 && <span>{format.format(day.count)}</span>}
                </div>
                {(days.length === 7 || i % 6 === 0 || i === last) && (
                  <span className="trend-date">{i === last ? '今天' : dateLabel(day.date)}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

export function UserTrend({ daily }: { daily: Day[] }) {
  const [days, setDays] = useState(7)
  return (
    <section className="panel user-trend" aria-label="每日新增用户">
      <div className="spread wrap">
        <h2>每日新增用户</h2>
        <div className="segments" role="group" aria-label="趋势范围">
          {[7, 30].map(n => (
            <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>近 {n} 天</button>
          ))}
        </div>
      </div>
      <DailyBars key={days} days={daily.slice(-days)} />
    </section>
  )
}
