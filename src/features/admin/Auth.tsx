import { useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { admin } from '../../shared/api'
import { useAction } from '../../shared/hooks'
import { BrandMark } from '../../shared/ui/BrandMark'
import { Failure } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Icon } from '../../shared/ui/Icon'
import { Section } from '../../shared/ui/Layout'

const studentURL = import.meta.env.VITE_STUDENT_URL || (import.meta.env.DEV ? 'http://localhost:5173/' : '/')

function PasswordField({ label, name, newPassword = false }: { label: string; name: string; newPassword?: boolean }) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const [caps, setCaps] = useState(false)
  return (
    <div className="field">
      <label htmlFor={id}>{label}<b aria-hidden="true"> *</b></label>
      <div className="password-input">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          name={name}
          autoComplete={newPassword ? 'new-password' : 'current-password'}
          required
          minLength={name === 'new_password' ? 12 : undefined}
          maxLength={newPassword ? 72 : undefined}
          onKeyUp={event => setCaps(event.getModifierState('CapsLock'))}
          onBlur={() => setCaps(false)}
        />
        <button
          type="button" className="link-button" onClick={() => setVisible(value => !value)}
          aria-controls={id} title={(visible ? '隐藏' : '显示') + label}
        >
          <Icon name={visible ? 'eye-off' : 'eye'} size={18} />
          <span className="sr-only">{visible ? '隐藏' : '显示'}{label}</span>
        </button>
      </div>
      {caps && <small role="status">大写锁定已开启</small>}
    </div>
  )
}

export function AdminLogin() {
  const action = useAction()
  return (
    <main className="admin-auth">
      <Section>
        <h1 className="admin-brand"><BrandMark /><span>运营后台登录</span></h1>
        <form
          className="form-grid"
          onSubmit={(event) => {
            event.preventDefault()
            const data = Object.fromEntries(new FormData(event.currentTarget))
            void action.run(async () => {
              // 登录表单显示在原管理路由上。会话更新后直接渲染该路由，保留申请编号和查询条件。
              await admin.login('/auth/login', data)
            })
          }}
        >
          <Field label="管理员账号" required>
            <input name="username" autoComplete="username" required maxLength={64} />
          </Field>
          <PasswordField label="密码" name="password" />
          <Failure error={action.error} />
          <button className="button primary" disabled={action.busy}>
            {action.busy ? '登录中…' : '登录后台'}
          </button>
          <a className="link-button" href={studentURL}>
            <Icon name="back" size={16} />返回学生端
          </a>
        </form>
      </Section>
    </main>
  )
}
export function AdminPassword({ first }: { first?: boolean }) {
  const navigate = useNavigate()
  const action = useAction()
  const form = (
    <Section className="admin-password">
      {first && <h1 className="admin-brand"><BrandMark /><span>运营后台</span></h1>}
      {first ? <h2>首次登录，请更换初始密码</h2> : <h1>修改密码</h1>}
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault()
          const { current_password, new_password, confirmation } = Object.fromEntries(
            new FormData(e.currentTarget),
          )
          void action.run(async () => {
            if (confirmation !== new_password) throw new Error('两次输入的新密码不一致')
            await admin.getJson('/auth/password', {
              method: 'POST',
              body: { current_password, new_password },
            })
            admin.set(null)
            if (!first) void navigate('/admin/', { replace: true })
          })
        }}
      >
        <Field label="当前密码" required>
          <input name="current_password" type="password" autoComplete="current-password" required />
        </Field>
        <Field label="新密码（至少 12 字符）" required>
          <input
            name="new_password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={72}
          />
        </Field>
        <Field label="确认新密码" required>
          <input
            name="confirmation"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={72}
          />
        </Field>
        <Failure error={action.error} />
        <button className="button primary" disabled={action.busy}>
          更新密码并重新登录
        </button>
      </form>
    </Section>
  )
  return first ? <main className="admin-auth">{form}</main> : form
}
