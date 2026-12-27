import { useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { admin } from '../../shared/api'
import { useAction } from '../../shared/hooks'
import { BrandMark } from '../../shared/ui/BrandMark'
import { Failure } from '../../shared/ui/Feedback'
import { Icon } from '../../shared/ui/Icon'
import { Modal } from '../../shared/ui/Modal'
import { groups } from './navigation'
import './navigation.css'

export function AdminNavigation() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const home = pathname === '/admin' ? '/admin' : '/admin/'
  const action = useAction()
  const links = (
    <>
      <nav aria-label="运营导航" className="admin-nav">
        {groups.map(({ title, links }) => (
          <div key={title || 'home'} className="admin-nav-group">
            {title && <h2>{title}</h2>}
            {links.map(([path, label, icon]) => (
              <NavLink key={path} end={!path} to={path ? '/admin/' + path : home} onClick={close}>
                <Icon name={icon} size={18} />{label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="admin-session">
        <NavLink to="/admin/password" onClick={close}><Icon name="lock" size={16} />修改密码</NavLink>
        <button
          className="link-button"
          disabled={action.busy}
          onClick={() => void action.run(async () => {
            await admin.getJson('/auth/logout', { method: 'POST' })
            admin.set(null)
            await navigate('/admin', { replace: true })
          })}
        >
          <Icon name="exit" size={16} />{action.busy ? '退出中…' : '退出'}
        </button>
      </div>
      <Failure error={action.error} />
    </>
  )
  return (
    <aside className="admin-sidebar">
      <Link to={home} className="admin-brand">
        <BrandMark />
        <span>运营后台</span>
      </Link>
      <button
        className="link-button admin-menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Icon name="menu" size={18} />导航
      </button>
      <div className="admin-navigation">{links}</div>
      {open && (
        <Modal className="admin-nav-dialog" title="运营导航" onClose={close} dismissOnBackdrop closeDisabled={action.busy}>
          {links}
        </Modal>
      )}
    </aside>
  )
}
