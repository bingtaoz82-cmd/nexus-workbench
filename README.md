# NEXUS · 个人工作台 — V2 ACID HUD

> 装进口袋的私人指挥中心。墨黑、荧光酸绿与熔岩橙，一套带雷达核心与中控导航轨的科幻终端皮肤。移动端优先，数据本地优先。

一个零构建、零后端的个人工作台：任务、今日日程、专注计时、便签和快捷入口都在一个页面里。所有个人数据只保存在当前浏览器的 `localStorage`，不经过任何服务器。

V2 视觉语言是一次彻底换肤：中控图标导航轨、HUD 切角面板、刻度线、方形仪表按钮、会旋转扫描的雷达核心，以及重新绘制的酸性荧光应用图标。新皮肤独立放在 `styles-v2.css`，不破坏原有交互逻辑。

![NEXUS 桌面端总览](screenshots/desktop-home.png)

## 立即使用

服务已在当前电脑启动：

| 设备 | 地址 |
| --- | --- |
| 电脑浏览器 | <http://127.0.0.1:4173/> |
| 手机（同一 Wi-Fi） | <http://192.168.1.139:4173/> |
| 任何网络（公网 HTTPS） | <https://drawn-cricket-treasurer-operating.trycloudflare.com/> |

> 局域网 IP 可能随网络变化。最稳妥的方式是在电脑端点击右上角的 **手机访问**，页面会自动读取当前 IP 并生成二维码，手机扫码即可。当前电脑的防火墙处于关闭状态，手机与电脑连接同一 Wi-Fi 后即可访问。

重启或换端口：

```bash
./start.sh                 # 默认 0.0.0.0:4173
PORT=8080 ./start.sh       # 自定义端口
```

只需要 Python 3.9+，无需安装依赖。

### 公网远程访问

当前公网地址是一个 **Cloudflare Quick Tunnel（临时 HTTPS 隧道）**，不依赖手机和电脑处在同一个 Wi-Fi：

```bash
./remote.sh start      # 启动本地服务 + 公网隧道，并打印公网地址
./remote.sh status     # 查看本地服务与公网隧道状态
./remote.sh url        # 只输出当前公网地址
./remote.sh stop       # 只停止公网隧道，局域网访问保持
./remote.sh stop-all   # 公网隧道和本地服务一起停止
```

首次执行会从 Cloudflare 官方 GitHub Release 下载 `cloudflared` 客户端到 `.runtime/bin/`（随包不携带该二进制）。

![公网手机访问二维码](screenshots/public-remote-connect.png)

需要知道的几点：

- **临时性**：Quick Tunnel 无需账号，但 Cloudflare 不保证可用性；电脑保持开机、联网且隧道进程存活时，当前地址才可用。电脑睡眠、断网或重启可能导致地址失效：先运行 `./remote.sh status` 检查；若隧道已停止，再运行 `./remote.sh start`（会得到一个新地址），页面里的二维码会自动跟随当前地址。
- **HTTPS 与 PWA**：通过公网 HTTPS 访问时，Service Worker 和离线缓存会正常启用，也可以「添加到主屏幕」。
- **数据不会跨地址自动迁移**：浏览器按“协议 + 域名 + 端口”隔离本地数据。之前在 `localhost` 或局域网地址里记录的任务/便签，需要先在「设置与数据 → 导出备份」导出，再到公网地址里「导入备份」。新地址首次打开会显示示例数据。
- **访客隔离**：公网服务器只提供应用静态文件，不保存任何人的任务、便签或专注记录。每个人打开公网地址，看到的都是自己浏览器里的本地数据；你已有的个人内容不会因为公网地址而出现在别人的浏览器里。
- **访问控制**：应用没有登录验证，请把公网链接当作私人链接分享。服务端已启用静态文件白名单与 CSP 安全头，README、源码、源码包、运行日志等不会通过公网地址暴露；`/api/info` 对公网请求也不会返回局域网 IP。
- 如果你需要**永久固定域名**，请继续看下面的静态托管部署，或使用你自己的 Cloudflare 账号创建 named tunnel。

### 手机使用

1. 手机与电脑连接同一个 Wi-Fi（当前电脑地址为 `192.168.1.139`）。
2. 打开上面的手机地址，或在电脑端点击「手机访问」后扫描二维码。
3. 在手机浏览器菜单中选择「添加到主屏幕」，之后可以从桌面图标直接打开。
4. 不在同一 Wi-Fi 时，直接打开上面的公网 HTTPS 地址，或在「手机访问」面板里扫描当前公网地址的二维码。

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
  <img src="screenshots/mobile-connect.png" width="300" alt="手机访问二维码" />
</p>

## 数据与隐私

- 存储位置：浏览器 `localStorage`，键名为 `nexus.portal.v1`。
- 应用不上传个人数据、不需要登录、没有云端同步；无论通过局域网还是公网地址访问，任务、便签和专注记录都只写进当前浏览器。
- 不同设备/不同浏览器之间的数据互不相通；换设备前在「设置与数据」中 **导出备份**，再到新设备 **导入备份**。
- 浏览器清理站点数据或使用无痕模式会导致数据丢失，建议定期导出备份。
- 公网地址没有登录验证，请把它当作私人链接；服务器不保存你的个人内容，但任何拿到链接的人都可以使用这套工具。
- 服务端只开放应用所需的静态文件和资产目录，并启用 `Content-Security-Policy`、`X-Frame-Options: DENY`、`X-Content-Type-Options: nosniff` 等安全头；源码、README、源码包、运行日志与隐藏文件均返回 404。
- 服务不会收集或写入任何个人数据，只按请求返回文件。

## 永久部署（可选）

如果不想依赖临时隧道和这台电脑，整个目录就是完整站点，可以直接拖到 Cloudflare Pages、Vercel、Netlify、GitHub Pages 等任意静态托管平台，无需构建命令。

- 部署到 HTTPS 后，`http://` 局域网访问限制不存在，手机可以在任意网络下打开。
- HTTPS 下 Service Worker 会自动启用，页面与核心资源可离线访问。
- 静态托管一般没有 `/api/info`，此时「手机访问」会回退为当前站点地址，二维码依然可用。
- 若部署在 GitHub Pages 的子路径下，页面内的相对路径、Manifest 和 Service Worker 都能正常工作；「手机访问」也会使用当前子路径。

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
