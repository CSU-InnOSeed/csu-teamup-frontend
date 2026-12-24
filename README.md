# 麓伴运营后台

本仓库单独构建管理端。Go 服务和学生端位于 `csu-teamup` 仓库，学生端目录为 `frontend/`。两端无需相互引用源码。

## 本地运行

使用 Node.js 22.12 或更高版本，在仓库根目录执行以下命令。

```sh
npm ci
npm run dev
```

打开 http://localhost:5174/admin/ 。默认将 `/admin/api/v1` 代理至 `http://127.0.0.1:8080`。可在 `.env.local` 中设置 `TEAMUP_BACKEND`。管理员由 Go 服务初始化，首次登录需改密。会话刷新仅使用管理端 Cookie。

## 检查与发布

```sh
npm run lint
npm run build
npx playwright install chromium
npm test
```

独立浏览器测试使用模拟接口，覆盖登录、刷新、审核页和退出。跨端测试由 `csu-teamup/frontend/tests/e2e` 运行，设置 `TEAMUP_ADMIN_DIR` 为本仓库绝对路径并提前构建管理端。

将本仓库的 `dist/` 内容发布到站点的 `/admin/` 子目录，保留用户端根目录。将 `/admin` 重定向到 `/admin/`，优先把 `/admin/api/v1/` 反向代理到 Go 服务，其他管理端页面回退至 `/admin/index.html`。不要将管理端文件覆盖到学生端的 `dist/` 根目录。后端审核邮件中的深链接沿用原地址。
