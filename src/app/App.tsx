import { RouterProvider, createBrowserRouter, Navigate } from 'react-router'
import { admin } from '../shared/api'
import { Failure, Skeleton } from '../shared/ui/Feedback'
import Admin from '../features/admin/Admin'

const sessionBoundary = {
    hydrateFallbackElement: <main className="page"><Skeleton /></main>,
    errorElement: (
        <main className="page">
            <Failure error={new Error('无法恢复登录状态，请检查网络后重试')} retry={() => window.location.reload()} />
        </main>
    ),
    shouldRevalidate: () => false,
}

const router = createBrowserRouter([
    { ...sessionBoundary, path: '/admin/*', loader: admin.restore, element: <Admin /> },
    { path: '*', element: <Navigate to="/admin/" replace /> },
])

export default function App() {
    return <RouterProvider router={router}/>
}
