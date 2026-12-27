import { defineConfig, loadEnv, type PreviewServer, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'

function redirectAdminRoot(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((req, res, next) => {
    if (!req.url || !/^\/admin(?:\?|$)/.test(req.url)) return next()
    res.writeHead(308, { Location: req.url.replace('/admin', '/admin/') })
    res.end()
  })
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['TEAMUP_', 'VITE_STUDENT_URL'])
  if (env.VITE_STUDENT_URL) {
    const url = new URL(env.VITE_STUDENT_URL)
    if (!['http:', 'https:'].includes(url.protocol) || url.href !== url.origin + '/') {
      throw new Error('VITE_STUDENT_URL 应为学生站的 HTTP(S) 根地址')
    }
  }
  const target = env.TEAMUP_BACKEND || 'http://127.0.0.1:8080'
  const proxy = { '/admin/api/v1': { target } }
  return {
    base: '/admin/',
    // The full admin stylesheet is about 8 KB gzipped. Keep route JS lazy and
    // avoid loading several tiny CSS files when opening a review link.
    build: { cssCodeSplit: false },
    plugins: [
      react(),
      { name: 'admin-root', configureServer: redirectAdminRoot, configurePreviewServer: redirectAdminRoot },
    ],
    server: { port: 5174, proxy },
    preview: { port: 4174, proxy },
  }
})
