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
  const env = loadEnv(mode, process.cwd(), 'TEAMUP_')
  const target = env.TEAMUP_BACKEND || 'http://127.0.0.1:8080'
  const proxy = { '/admin/api/v1': { target } }
  return {
    base: '/admin/',
    plugins: [
      react(),
      { name: 'admin-root', configureServer: redirectAdminRoot, configurePreviewServer: redirectAdminRoot },
    ],
    server: { port: 5174, proxy },
    preview: { port: 4174, proxy },
  }
})
