import { useState } from 'react'
import { useParams } from 'react-router'
import { admin } from '../../shared/api'
import { useMutation, useResource } from '../../shared/hooks'
import { Failure, Skeleton } from '../../shared/ui/Feedback'
import { Field } from '../../shared/ui/Field'
import { Section } from '../../shared/ui/Layout'
import { Modal } from '../../shared/ui/Modal'
import { AdminTitle, BackToList, RecordCell, Table } from './components'

export function CreateAdmin({ close, done }: { close: () => void; done: () => void }) {
  const action = useMutation(done)
  return (
    <Modal title="新增管理员" onClose={action.check ?? close} closeDisabled={action.busy}>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault()
          const body = Object.fromEntries(new FormData(e.currentTarget))
          void action.run(async () => {
            await admin.getJson('/admins', { method: 'POST', body })
            done()
          })
        }}
      >
        <Field label="管理员用户名" required>
          <input name="username" disabled={action.disabled} required minLength={3} maxLength={64} />
        </Field>
        <Field label="临时密码" required>
          <input
            name="password" disabled={action.disabled}
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={72}
          />
        </Field>
        <Failure error={action.error} check={action.check} />
        <button className="button primary" disabled={action.disabled}>
          {action.busy ? '创建中…' : '创建'}
        </button>
      </form>
    </Modal>
  )
}

export function AdminRoles() {
  const [change, setChange] = useState<{ role: string; revoke: boolean }>()
  const [notice, setNotice] = useState('')
  const { id } = useParams()
  const base = '/admins/' + id + '/roles'
  const source = useResource<{ assigned: { role: string }[] | null; definitions: Record<string, string[]> }>(
    base,
    admin,
  )
  const action = useMutation(() => { setChange(undefined); source.reload() })
  return (
    <>
      <AdminTitle title="管理员角色">
        <BackToList />
      </AdminTitle>
      <Failure error={source.error} retry={source.reload} />
      {notice && <p className="banner" role="status">{notice}</p>}
      {source.loading && <Skeleton count={1} />}
      {source.data && (
        <Section>
          <Table records="roles" caption="管理员角色" headings={['角色', '权限', '操作']}>
            {Object.entries(source.data.definitions).map(([role, permissions]) => {
              const assigned = source.data?.assigned?.some((item) => item.role === role)
              return (
                <tr key={role}>
                  <RecordCell field="role" label="角色">{role}</RecordCell>
                  <RecordCell field="permissions" label="权限">{permissions.join('、')}</RecordCell>
                  <td className="record-actions">
                    <button
                      className={'button ' + (assigned ? 'danger' : '')}
                      disabled={action.busy || source.refreshing || !!source.error}
                      onClick={() => {
                        action.clear()
                        setNotice('')
                        setChange({ role, revoke: Boolean(assigned) })
                      }}
                    >
                      {assigned ? '撤销角色' : '授予角色'}
                    </button>
                  </td>
                </tr>
              )
            })}
          </Table>
        </Section>
      )}
      {change && (
        <Modal title={change.revoke ? '撤销角色' : '授予角色'} onClose={action.check ?? (() => setChange(undefined))} closeDisabled={action.busy}>
          <div className="form-grid">
            <p>确认{change.revoke ? '撤销' : '授予'}管理员 {id} 的 {change.role} 角色？</p>
            <Failure error={action.error} check={action.check} />
            <button
              className={'button ' + (change.revoke ? 'danger' : 'primary')}
              disabled={action.disabled}
              onClick={() => void action.run(async () => {
                await admin.getJson(base + '/' + change.role, { method: change.revoke ? 'DELETE' : 'PUT' })
                setNotice('已' + (change.revoke ? '撤销' : '授予') + change.role + ' 角色')
                setChange(undefined)
                source.reload()
              })}
            >
              {action.busy ? '提交中…' : change.revoke ? '确认撤销' : '确认授予'}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
