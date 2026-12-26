# 麓伴运营后台

自 v1.0.0 起本仓库只构建运营后台。Go 服务和学生端位于 [csu-teamup](https://github.com/CSU-InnOSeed/csu-teamup)，学生端目录为 `frontend/`。原先从本仓库发布学生站的任务应切换到主仓，两个站点使用独立的构建目录。

## 本地运行

使用 Node.js 22.12 或更高版本，在仓库根目录执行以下命令。

```sh
npm ci
npm run dev
```

打开 http://localhost:5174/admin/ 。默认将 `/admin/api/v1` 代理至 `http://127.0.0.1:8080`。可在 `.env.local` 中设置 `TEAMUP_BACKEND`。管理员由 Go 服务初始化，首次登录需改密。会话刷新仅使用管理端 Cookie。

登录页的“返回学生端”在开发模式下默认打开 http://localhost:5173/ 。在独立域名上部署时，构建前将 `VITE_STUDENT_URL` 设为学生站的 HTTP(S) 根地址，例如 `https://students.example.org`。同域生产部署可留空，浏览器将整页访问站点根路径。不要在 `VITE_` 变量中写入密钥。

## 校园认证群提醒

系统管理员可在「运营配置 → QQ 群提醒」按指引绑定群聊。密钥仅由 Go 服务读取。后端未提供 QQ 接口时继续显示原审核邮件开关。完成群内确认后停止逐地址提醒，切回邮件可解除群绑定。

## 检查与发布

```sh
npm run lint
npm run build
npx playwright install chromium
npm test
```

独立浏览器测试使用模拟接口，覆盖审核链接直接登录、首次改密后重新登录、返回学生站、筛选、图片预览、QQ 群提醒和退出。跨端测试由 `csu-teamup/frontend/tests/e2e` 运行，设置 `TEAMUP_ADMIN_DIR` 为本仓库绝对路径并提前构建管理端。

[管理仓 CI](.github/workflows/ci.yml) 在向 `main` 提交 PR 或推送时执行代码检查、构建和独立浏览器测试。通过后调用主仓的共享验收工作流，将本次管理端提交与主仓 `main` 配对。PR 运行快速联调，推送后运行一次全量。工作流只使用临时测试服务，不连接生产服务器。

从 [Actions → 麓伴前后端配对验收](https://github.com/CSU-InnOSeed/csu-teamup-frontend/actions/workflows/teamup-regression.yml) 手动运行时，选择管理端版本，填写主仓 API 的 40 位小写提交号 `backend_sha`。学生端默认使用同一提交，也可用 `student_sha` 独立指定。默认 `extended` 保留逐模块检查和连续两轮回归，也可以选择 `smoke` 或 `full`。运行摘要列出实际的三个提交号。需要直接输入管理端提交号时，使用[主仓入口与验收说明](https://github.com/CSU-InnOSeed/csu-teamup/blob/main/docs/ci.md)。

## 站点路由

- 管理端始终使用 `/admin/` 作为资源与页面前缀。独立域名下将 `/` 和 `/admin` 转到 `/admin/`。同域部署时 `/` 仍由学生端提供。
- 优先把 `/admin/api/v1/` 原样代理到 Go。将 `/admin/assets/` 和 `/admin/brand/` 映射到 `dist/assets/` 和 `dist/brand/`，缺失文件返回 404。其他后台页面回退到管理端的 `dist/index.html`，支持刷新和直达详情。
- 在主仓配置 `admin_website` 指向管理域名根地址。登录或首次改密时，当前管理路由保留在地址栏，登录成功后继续处理原申请。旧学生域名上的审核链接应兼容转跳。
- 切换前核对两站配置与 API 版本。保留上一版构建产物，验证未登录打开具体审核链接、登录后回到同一申请、页面刷新及退出。详见[双站部署说明](https://github.com/CSU-InnOSeed/csu-teamup/blob/main/docs/operations.md)。
