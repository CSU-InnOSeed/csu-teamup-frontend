import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { useAdminSession, usePageTransition } from '../../shared/hooks'
import { Skeleton } from '../../shared/ui/Feedback'
import { AdminNavigation } from './AdminNavigation'
import { AdminLogin, AdminPassword } from './Auth'
import { sectionTitle } from './navigation'
import './admin.css'

const AdminList = lazy(() => import('./AdminList').then(m => ({ default: m.AdminList })))
const AdminRoles = lazy(() => import('./AdminRoles').then(m => ({ default: m.AdminRoles })))
const Dictionary = lazy(() => import('./Dictionary').then(m => ({ default: m.Dictionary })))
const FeedbackReview = lazy(() => import('./FeedbackReview').then(m => ({ default: m.FeedbackReview })))
const Overview = lazy(() => import('./Overview').then(m => ({ default: m.Overview })))
const Policy = lazy(() => import('./Policy').then(m => ({ default: m.Policy })))
const RecruitmentReview = lazy(() => import('./RecruitmentReview').then(m => ({ default: m.RecruitmentReview })))
const ReportReview = lazy(() => import('./ReportReview').then(m => ({ default: m.ReportReview })))
const VerificationReview = lazy(() => import('./VerificationReview').then(m => ({ default: m.VerificationReview })))

export default function Admin() {
  const session = useAdminSession()
  const { pathname } = useLocation()
  const title = !session ? '登录后台' : session.must_change_password ? '修改密码' : sectionTitle(pathname.split('/')[2] || '')
  useEffect(() => {
    const previous = document.title
    document.title = title + ' · 麓伴运营后台'
    return () => { document.title = previous }
  }, [title])
  if (!session) return <AdminLogin />
  if (session.must_change_password) return <AdminPassword first />
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<Overview />} />
        <Route path="password" element={<AdminPassword />} />
        <Route
          path="verification-requests"
          element={<AdminList key="verify" kind="verification-requests" />}
        />
        <Route path="verification-requests/:id" element={<VerificationReview />} />
        <Route path="recruitments" element={<AdminList key="recruit" kind="recruitments" />} />
        <Route path="recruitments/:id" element={<RecruitmentReview />} />
        <Route path="users" element={<AdminList key="users" kind="users" />} />
        <Route path="reports" element={<AdminList key="reports" kind="reports" />} />
        <Route path="reports/:id" element={<ReportReview />} />
        <Route path="feedback" element={<AdminList key="feedback" kind="feedback" />} />
        <Route path="feedback/:id" element={<FeedbackReview />} />
        <Route path="appeals" element={<AdminList key="appeals" kind="appeals" />} />
        <Route
          path="school-suggestions"
          element={<AdminList key="school-suggestions" kind="school-suggestions" />}
        />
        <Route path="audit" element={<AdminList key="audit" kind="audit" />} />
        <Route path="jobs" element={<AdminList key="jobs" kind="jobs" />} />
        <Route path="admins" element={<AdminList key="admins" kind="admins" />} />
        <Route path="admins/:id" element={<AdminRoles />} />
        <Route path="dictionary" element={<Dictionary />} />
        <Route path="policy" element={<Policy />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  )
}

function AdminLayout() {
  const { pathname } = useLocation()
  const page = usePageTransition<HTMLElement>(pathname)
  return (
    <div className="admin-shell">
      <a className="skip-main" href="#admin-main">跳到主要内容</a>
      <AdminNavigation />
      <main id="admin-main" tabIndex={-1} ref={page} className="admin-main stack">
        <Suspense fallback={<Skeleton />}>
          <Outlet key={pathname} />
        </Suspense>
      </main>
    </div>
  )
}
