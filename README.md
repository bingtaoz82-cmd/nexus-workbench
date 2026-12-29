# NEXUS · 个人工作台 — V2 ACID HUD

> 装进口袋的私人指挥中心。墨黑、荧光酸绿与熔岩橙，一套带雷达核心与中控导航轨的科幻终端皮肤。移动端优先，数据本地优先。

一个零构建、零后端的个人工作台：任务、今日日程、专注计时、便签和快捷入口都在一个页面里。所有个人数据只保存在当前浏览器的 `localStorage`，不经过任何服务器。

V2 视觉语言是一次彻底换肤：中控图标导航轨、HUD 切角面板、刻度线、方形仪表按钮、会旋转扫描的雷达核心，以及重新绘制的酸性荧光应用图标。新皮肤独立放在 `styles-v2.css`，不破坏原有交互逻辑。

![NEXUS 桌面端总览](screenshots/desktop-home.png)

## 立即使用

**永久访问（任何网络）**：<https://bingtaoz82-cmd.github.io/nexus-workbench/>  
**源码仓库**：<https://github.com/bingtaoz82-cmd/nexus-workbench>

![永久入口二维码](screenshots/permanent-qr.png)

手机扫码或直接打开即可。添加到主屏幕后可以像 App 一样使用。GitHub Pages 提供 HTTPS 与 Service Worker，电脑关机后也能访问；你的任务、便签和专注记录仍然只保存在当前浏览器里。

### 本地运行（可选）

要在本机继续开发或做局域网演示：

```bash
./start.sh                 # 默认 0.0.0.0:4173
PORT=8080 ./start.sh       # 自定义端口
```

打开 <http://127.0.0.1:4173/>。手机与电脑在同一 Wi-Fi 时，在电脑端点击右上角 **手机访问**，页面会自动读取当前局域网 IP 并生成二维码。只需要 Python 3.9+，无需安装依赖。

### 临时隧道工具（可选）

`remote.sh` 可以把本地版本临时映射到一个公网 HTTPS 地址，方便在没有永久托管时分享草稿：

```bash
./remote.sh start      # 启动本地服务 + 公网隧道，并打印公网地址
./remote.sh status     # 查看本地服务与公网隧道状态
./remote.sh url        # 只输出当前公网地址
./remote.sh stop       # 只停止公网隧道，局域网访问保持
```

首次执行会从 Cloudflare 官方 GitHub Release 下载 `cloudflared` 客户端到 `.runtime/bin/`（随包不携带该二进制）。

这是临时地址，依赖本机开机联网，Cloudflare 不保证可用性；需要长期访问时请使用上面的 GitHub Pages 永久入口。

### 手机使用

1. 打开永久地址 <https://bingtaoz82-cmd.github.io/nexus-workbench/>，或扫描上方二维码。
2. 在手机浏览器菜单中选择「添加到主屏幕」，之后可以从桌面图标直接打开。
3. 本地开发时，手机与电脑连接同一个 Wi-Fi，打开 `http://<电脑局域网IP>:4173/`，或在电脑端「手机访问」面板扫码。
4. 浏览器按“协议 + 域名 + 端口”隔离本地数据：之前在局域网地址或临时隧道里记录的内容，需要先「导出备份」，再到永久地址「导入备份」。

![移动端](screenshots/mobile-home.png)

## 功能

- **总览**：动态问候语、实时进度环、今日完成度、专注时长、日程进度、下一项任务。
- **任务**：快速添加、完整新建弹窗（截止时间 + 优先级）、待办/今天/本周/已完成筛选、删除后撤销。
- **今日日程**：时间线视图，支持添加、完成、删除与撤销。
- **专注计时**：25 分钟专注、5 分钟短休、15 分钟长休；环形进度、开始/暂停、刷新后续跑、完成记录与提示音。
- **便签**：首页快速记录 + 便签页完整编辑；6 种标记色、长文输入、删除撤销。
- **快捷入口**：添加、校验、管理常用网页；新入口会自动置顶。
- **个性化**：称呼、提示音开关。
- **数据**：一键导出 JSON 备份、导入备份、恢复示例数据、清空全部数据。
- **公网访问**：内置 `remote.sh` 一键启动 Cloudflare HTTPS 临时隧道，二维码自动同步为公网地址，并启用 Service Worker。
- **移动端**：底部导航、底部抽屉弹层、刘海/灵动岛安全区适配、无横向溢出。
- **PWA**：可安装清单、应用图标、离线缓存（HTTPS 或 localhost 下启用完整离线能力）。

### 更多界面

| 桌面端 | 移动端 |
| --- | --- |
| ![任务页](screenshots/desktop-tasks.png) | ![移动端任务页](screenshots/mobile-tasks.png) |
| ![专注页](screenshots/desktop-focus.png) | ![移动端专注页](screenshots/mobile-focus.png) |
| ![便签页](screenshots/desktop-notes.png) | ![移动端便签页](screenshots/mobile-notes.png) |

移动端设置抽屉与手机访问面板：

<p>
  <img src="screenshots/mobile-settings.png" width="300" alt="移动端设置抽屉" />
  <img src="screenshots/permanent-remote-connect.png" width="300" alt="公网手机访问二维码" />
</p>

## 数据与隐私

- 存储位置：浏览器 `localStorage`，键名为 `nexus.portal.v1`。
- 应用不上传个人数据、不需要登录、没有云端同步；无论通过局域网还是公网地址访问，任务、便签和专注记录都只写进当前浏览器。
- 不同设备/不同浏览器之间的数据互不相通；换设备前在「设置与数据」中 **导出备份**，再到新设备 **导入备份**。
- 浏览器清理站点数据或使用无痕模式会导致数据丢失，建议定期导出备份。
- 公开链接没有登录验证，可以把它当作公开链接分享；服务器不保存个人内容，但任何拿到链接的人都可以使用这套工具，各人只能看到自己浏览器里的本地数据。
- 本地服务（以及 `remote.sh` 建立的临时隧道）只开放应用所需的静态文件和资产目录，并启用 `Content-Security-Policy`、`X-Frame-Options: DENY`、`X-Content-Type-Options: nosniff` 等安全头；源码、README、源码包、运行日志与隐藏文件均返回 404。GitHub Pages 上仓库本身是公开的开源仓库，README 和源码可公开查看，但仓库不包含密码、OAuth token、运行日志或你的任务/便签数据。
- 服务不会收集或写入任何个人数据，只按请求返回文件。

## 部署与更新

当前永久站点由 **GitHub Pages** 提供：<https://bingtaoz82-cmd.github.io/nexus-workbench/>，源码仓库的 `main` 分支根目录即发布源，推送新提交后会自动重新构建。

- HTTPS 下 Service Worker 自动启用，页面与核心资源可离线访问，支持添加到主屏幕。
- 页面使用相对路径，部署在 GitHub Pages 子路径下也能正常加载资源，Manifest 和 Service Worker 的作用域都在 `/nexus-workbench/`。
- 「手机访问」在公网站点会使用当前页面地址生成二维码，不再依赖局域网 IP。
- 整个目录也可以直接部署到 Cloudflare Pages、Vercel、Netlify 等任意静态托管平台，无需构建命令。

## 键盘快捷键

- 在总览或专注页、焦点不在输入框/按钮上时，按 `空格` 开始/暂停计时。
- 其余交互均可用键盘与标准浏览器控件完成，原生 `<dialog>` 支持 Esc 关闭与焦点循环。

## 项目结构

```text
.
├── index.html                  # 应用外壳与 SVG 图标库
├── styles.css                  # 基础布局、动效与响应式样式
├── styles-v2.css               # V2 ACID HUD 皮肤（配色、导航轨、雷达核心、切角面板、弹层）
├── app.js                      # 状态管理、视图渲染、计时器与导入导出
├── server.py                   # 零依赖本地服务 + /api/info 局域网地址
├── start.sh                    # 启动脚本
├── remote.sh                   # 一键公网 HTTPS 临时隧道（Cloudflare Quick Tunnel）
├── .nojekyll                   # 让 GitHub Pages 原样发布静态文件
├── manifest.webmanifest        # PWA 应用清单
├── sw.js                       # Service Worker 离线缓存
├── assets/
│   ├── fonts/                  # 自托管 Space Grotesk / JetBrains Mono
│   ├── icons/                  # favicon、PWA 图标、Apple Touch Icon
│   └── vendor/qrcode.js        # 二维码生成（MIT）
├── tools/make_icons.py         # 重新生成应用图标（Pillow + numpy）
├── screenshots/                # 本说明使用的界面截图
├── .runtime/                   # 运行时状态（二进制、PID、日志、当前公网地址；不随包分发）
└── README.md
```

## 已验证

- Playwright 端到端测试 15 项全部通过：任务、日程、便签、快捷入口、设置、计时器、导入导出、清空/恢复、移动端底部抽屉与可访问名称检查。
- 桌面与移动端响应式检查：320 / 390 / 768 / 1024 / 1200 / 1280 / 1440 / 1920 宽度下无横向溢出。
- Service Worker 离线测试通过（localhost）：在断网状态下刷新后，页面、字体与样式仍可加载。
- GitHub Pages 永久部署验证通过：主页面与资源返回 200、手机访问面板二维码指向永久地址、Service Worker 在 `/nexus-workbench/` 作用域接管，断网刷新正常。
- 公网 HTTPS 隧道验证通过：外部网络可访问、手机访问面板生成公网二维码、Service Worker 在公网源成功接管，且源码/文档/日志路径返回 404。
- 浏览器控制台无应用错误。

## 自定义

- V2 配色、圆角、导航轨与雷达核心：`styles-v2.css` 顶部的 `:root` 变量与 `ACID HUD` 分组；基础布局与动效在 `styles.css`。
- 专注时长与模式：`app.js` 中的 `TIMER_MODES`。
- 首次打开的示例数据：`app.js` 中的 `createSeedState()`（仅在没有本地数据时生效；也可在设置里恢复）。
- 图标：修改 `tools/make_icons.py` 后运行 `python3 tools/make_icons.py`（需要 Pillow 与 numpy，或使用工作区自带的 Python 运行时）。
- 远程访问脚本：`remote.sh` 默认使用 `4173` 端口；设置 `PORT=8080 ./remote.sh start` 可以换端口（同时保持本地服务使用同一端口）。

## 字体与第三方资源

- [Space Grotesk](https://github.com/floriankarsten/space-grotesk) — SIL Open Font License 1.1，许可证见 `assets/fonts/OFL-SpaceGrotesk.txt`。
- [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) — SIL Open Font License 1.1，许可证见 `assets/fonts/OFL-JetBrainsMono.txt`。
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) — MIT License，许可证见 `assets/vendor/qrcode-LICENSE.txt`。
- 公网隧道客户端：[Cloudflare `cloudflared`](https://github.com/cloudflare/cloudflared)（运行 `./remote.sh start` 时按需从官方 Release 下载，不随项目源码包分发）。
