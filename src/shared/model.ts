export type Entry = { id: string; name: string; city_id?: string; school_id?: string; enabled?: boolean }
export type Category = { code: string; name: string; enabled: boolean }
export const categoryNames: Record<string, string> = {
  COMPETITION: '竞赛',
  SPORT: '运动',
  GAME: '游戏',
  STUDY: '学习',
  OTHER: '其他',
}
export const extraLabels: Record<string, Record<string, string>> = {
  COMPETITION: { name: '赛事名称', role: '角色', skills: '技能', goal: '参赛目标', commitment: '投入时间' },
  SPORT: { sport: '运动项目', level: '水平', equipment: '装备' },
  GAME: { game: '游戏', platform: '平台', level: '段位', style: '玩法', voice: '语音要求' },
  STUDY: { subject: '学科', goal: '学习目标', frequency: '频率' },
  OTHER: { requirements: '补充要求' },
}

export function extraFacts(team: Pick<RecruitInput, 'category' | 'extra'>) {
  const legacy = team.category === 'OTHER' ? { interest: '原活动方向', experience: '经验', equipment: '装备' } : {}
  return Object.entries({ ...extraLabels[team.category], ...legacy }).flatMap(([key, label]) => {
    const value = team.extra?.[key]?.trim()
    return value ? [{ key, label, value }] : []
  })
}

export const statusNames: Record<string, string> = {
  OPEN: '招募中',
  PAUSED: '已暂停',
  CLOSED: '已关闭',
  FULL: '已招满',
  EXPIRED: '已过期',
  HIDDEN: '已下架',
  ACTIVE: '进行中',
  ENDED: '已结束',
  CANCELLED: '已取消',
  UNVERIFIED: '未认证',
  PENDING: '待处理',
  RECONFIRM: '等学生确认',
  ROLE_OFFER: '等本人回应调剂',
  APPROVED: '校园身份已审核',
  REJECTED: '未通过',
  REVOKED: '已撤销',
  WITHDRAWN: '已撤回',
  ACCEPTED: '已通过',
  INVALIDATED: '已失效',
  IN_REVIEW: '处理中',
  RESOLVED: '已处理',
  DISMISSED: '不成立',
}
export const verificationStatusNames: Record<string, string> = {
  PENDING: '待审核',
  APPROVED: '已通过',
  REJECTED: '已退回',
  WITHDRAWN: '已撤回',
  REVOKED: '已撤销',
}
export const visibilityNames: Record<string, string> = {
  SCHOOL: '本校可见',
  CITY: '本市可见',
  PUBLIC: '所有人可见',
}
export const feeNames: Record<string, string> = { FREE: '免费', AA: 'AA', OTHER: '其他' }
export const contactNames: Record<string, string> = {
  WECHAT: '微信号',
  QQ: 'QQ 号',
  QQ_GROUP: 'QQ群号',
  WECHAT_QR: '微信二维码',
  QQ_QR: 'QQ 二维码',
}

export type Contact = { type: string; value?: string; asset_id?: string; note?: string }
export type CompetitionRole = {
  id?: string
  name: string
  target: number
  skills?: string
  external_count: number
  owner?: boolean
}
export type RecruitInput = {
  seeking?: boolean
  linked_card?: boolean
  role_plan?: CompetitionRole[]
  contact_mode?: 'EXTERNAL' | 'IN_APP'
  category: string
  title: string
  description: string
  requirements: string
  time_type: string
  weekday?: number
  repeat_until?: string
  time_note: string
  start_at: string | null
  end_at: string | null
  deadline?: string
  location_type: string
  location: string
  capacity: number
  external_count: number
  visibility: string
  join_mode: string
  fee_type: string
  fee_note: string
  tags: string[]
  asset_ids: string[]
  extra: Record<string, string>
  contacts: Contact[]
}
const calendarDay = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'short',
})
const dateTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const fullDateTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const clock = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
export function clockLabel(value?: string | null) {
  if (!value || value.startsWith('0001-') || Number.isNaN(Date.parse(value))) return ''
  return clock.format(new Date(value))
}
export function dateLabel(value?: string | null, full = false) {
  if (!value || value.startsWith('0001-') || Number.isNaN(Date.parse(value))) return ''
  return (full ? fullDateTime : dateTime).format(new Date(value))
}
export type Slot = { start_at: string; end_at: string; location?: string; location_type?: string; id?: string }
export function slotLabel(slot: Slot, full = false) {
  return (
    dateLabel(slot.start_at, full) +
    '–' +
    (calendarDay.format(new Date(slot.start_at)) === calendarDay.format(new Date(slot.end_at))
      ? clockLabel(slot.end_at)
      : dateLabel(slot.end_at, true))
  )
}
export function timeLabel(
  team: Pick<RecruitInput, 'start_at' | 'end_at' | 'time_type' | 'time_note' | 'weekday' | 'repeat_until'> & {
    sessions?: Slot[]
  },
) {
  if (team.time_type === 'WEEKLY') {
    if (team.sessions)
      return team.sessions[0] ? '每周 · 最近一场 ' + slotLabel(team.sessions[0]) : '每周 · 暂无后续场次'
    const day = team.weekday ? '每周' + ' 一二三四五六日'[team.weekday] : '每周重复'
    return team.start_at && team.end_at
      ? day +
          ' ' +
          clockLabel(team.start_at) +
          '–' +
          clockLabel(team.end_at) +
          ' · ' +
          dateLabel(team.start_at, true).split(' ')[0] +
          ' 起，至 ' +
          team.repeat_until
      : day
  }
  if (team.time_type === 'FIXED') {
    const start = dateLabel(team.start_at)
    const end = dateLabel(team.end_at)
    if (start && end && team.start_at && team.end_at) {
      const from = new Date(team.start_at)
      const to = new Date(team.end_at)
      if (calendarDay.format(from) === calendarDay.format(to)) return start + '–' + clock.format(to)
      return dateLabel(team.start_at, true) + ' 至 ' + dateLabel(team.end_at, true)
    }
    return start || end
  }
  return team.time_note || (team.time_type === 'RECURRING' ? '周期活动' : '时间协商')
}
