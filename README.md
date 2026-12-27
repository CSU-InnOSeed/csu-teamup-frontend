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

## 日常审核

- 工作概览中的待办可直接进入对应队列。校园认证默认查看待审核申请，反馈默认查看待处理项。选择“全部”后刷新会保留选择。用详情页的“返回列表”回到原筛选和页码，原记录移出队列时定位到相邻记录。
- 认证通过或退回、举报结案或标记不成立、反馈回复成功后，页面会重新读取本条记录。点击“下一条”才会重新查询队列并打开其他待办。开始处理举报时仍留在原工单。每次写入都需要管理员明确操作。
- 预览材料时用 ← 和 → 翻页，R 顺时针旋转，+ 和 - 调整缩放，0 复位，Esc 关闭。无法读取的图片可单独重试，翻页保留原编号。
- 遇到并发修改、写入超时或响应中断，按“核对最新状态”读取服务器记录。核对结果后再决定是否提交。没有自动重发。草稿只在当前页面保留，离开前请确认处理结果。
- 已通过的历史申请保留原审核结论。撤销操作只针对当前认证对应的申请，并会暂停该用户发起的招募。管理接口需返回 `current_identity` 并支持按 `verification_id` 核对，旧服务未提供来源信息时撤销按钮不可用。配对部署时先更新 Go 服务。

## 校园认证群提醒

系统管理员可在「运营配置 → QQ 群提醒」按指引绑定群聊。密钥仅由 Go 服务读取。后端未提供 QQ 接口时继续显示原审核邮件开关。完成群内确认后停止逐地址提醒，切回邮件可解除群绑定。

## 检查与发布

```sh
npm run lint
npm run build
npx playwright install chromium
npm test
```

独立浏览器测试使用模拟接口，覆盖审核链接直接登录、首次改密后重新登录、返回学生站、连续审核、历史认证、窄屏列表、学校搜索、材料预览、权限和网络异常、QQ 群提醒和退出。跨端测试由 `csu-teamup/frontend/tests/e2e` 运行，设置 `TEAMUP_ADMIN_DIR` 为本仓库绝对路径并提前构建管理端。

[管理仓 CI](.github/workflows/ci.yml) 在向 `main` 提交 PR 或推送时执行代码检查、构建和独立浏览器测试。通过后调用主仓的共享验收工作流，将本次管理端提交与主仓 `main` 配对。PR 运行快速联调，推送后运行一次全量。工作流只使用临时测试服务，不连接生产服务器。

从 [Actions → 麓伴前后端配对验收](https://github.com/CSU-InnOSeed/csu-teamup-frontend/actions/workflows/teamup-regression.yml) 手动运行时，选择管理端版本，填写主仓 API 的 40 位小写提交号 `backend_sha`。学生端默认使用同一提交，也可用 `student_sha` 独立指定。默认 `extended` 保留逐模块检查和连续两轮回归，也可以选择 `smoke` 或 `full`。运行摘要列出实际的三个提交号。需要直接输入管理端提交号时，使用[主仓入口与验收说明](https://github.com/CSU-InnOSeed/csu-teamup/blob/main/docs/ci.md)。

## 站点路由

- 管理端始终使用 `/admin/` 作为资源与页面前缀。独立域名下将 `/` 和 `/admin` 转到 `/admin/`。同域部署时 `/` 仍由学生端提供。
- 优先把 `/admin/api/v1/` 原样代理到 Go。将 `/admin/assets/` 和 `/admin/brand/` 映射到 `dist/assets/` 和 `dist/brand/`，缺失文件返回 404。其他后台页面回退到管理端的 `dist/index.html`，支持刷新和直达详情。
- 在主仓配置 `admin_website` 指向管理域名根地址。登录或首次改密时，当前管理路由保留在地址栏，登录成功后继续处理原申请。旧学生域名上的审核链接应兼容转跳。
- 切换前核对两站配置与 API 版本。保留上一版构建产物，验证未登录打开具体审核链接、登录后回到同一申请、页面刷新及退出。详见[双站部署说明](https://github.com/CSU-InnOSeed/csu-teamup/blob/main/docs/operations.md)。
