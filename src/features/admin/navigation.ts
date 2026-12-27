type NavGroup = { title?: string; links: [path: string, label: string, icon: string][] }

export const groups: NavGroup[] = [
  { links: [['', '工作概览', 'grid']] },
  {
    title: '审核与处理',
    links: [
      ['verification-requests', '校园认证', 'shield'],
      ['reports', '举报工单', 'flag'],
      ['feedback', '用户反馈', 'message'],
      ['appeals', '申诉处理', 'inbox'],
      ['school-suggestions', '补录申请', 'pin'],
    ],
  },
  {
    title: '内容与用户',
    links: [
      ['recruitments', '招募管理', 'clipboard'],
      ['users', '用户管理', 'users'],
      ['dictionary', '学校与分类', 'book'],
    ],
  },
  {
    title: '系统管理',
    links: [
      ['audit', '审计记录', 'clock'],
      ['policy', '运营配置', 'settings'],
      ['admins', '管理员', 'user'],
      ['jobs', '清理任务', 'trash'],
    ],
  },
]

const titles = new Map(groups.flatMap(group => group.links.map(([path, label]) => [path, label] as const)))
titles.set('password', '修改密码')

export function sectionTitle(path: string) {
  return titles.get(path) ?? '运营后台'
}
