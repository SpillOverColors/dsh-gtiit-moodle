# GTIIT for Codex 1.3.1

本目录是独立的 Codex 插件市场。下载后请保留整个目录（包括隐藏的 .agents、.codex-plugin 与 .mcp.json）。DSH 用户请使用仓库根目录的安装说明。

在 Windows 或 macOS（Apple Silicon/ARM）桌面版 Codex 的新对话中输入「启动 GTIIT 插件」。每次启动都会重新读取 Moodle 课程、日程和相关学情。切换面板标签不会重新启动插件。升级后请新开对话，仍加载旧版时再重启 Codex。

1. 点击「连接 GTIIT Moodle」，在默认 Edge 或 Chrome 的专用窗口完成学校登录和 MFA。登录请求有效期五分钟。
2. 如果出现「Login via Office 365」或「打开应用」，请本人点击。面板收到并验证学校回调后自动进入总览。
3. 每次新启动或登录完成后，插件自动读取 WeBWorK。日程里的「刷新 WeBWorK」可再次核对。旧版用户首次使用时可能需要在新窗口登录一次。

## Student 门户

在「总览」点击「连接 Student」，插件使用系统默认的 Edge 或 Chrome 打开独立窗口。请本人完成登录和 MFA。插件自动读取总览及本学期已开始各周的考勤，未公布的数据显示为「—」。下次启动直接读取本地记录。只有「刷新 Student」会重新访问门户，普通「刷新」只更新 Moodle。登录等待最多五分钟，可以取消。

插件逐周选择页面提供的周次，对照学校页面正常加载的周报响应和每门课实际显示的分类与次数。全部一致才继续。核对失败时停在当周，标明已读范围。按实到合计除以应到合计计算出勤率，不计应到为零的项目。展开「分类出勤」可查看逐周明细。

依赖本机 Codex 运行时提供的 playwright-core。完整核对后，插件在 Windows 使用当前用户 DPAPI，在 macOS 使用用户钥匙串保护的 AES-GCM 密钥，按 Moodle 账号保存到平台数据目录下的 <账号目录>/student.dat。部分结果不覆盖完整记录。「断开门户」关闭专用窗口，保留本地记录。Windows 浏览器配置目录为 %LOCALAPPDATA%\\GTIIT-Codex\\Student，macOS 为 ~/Library/Application Support/GTIIT-Codex/Student。断开不等于学校账号退出。

## 登录与会话

Moodle Mobile 登录、课程链接与 WeBWorK 共用平台数据目录下的 Moodle 专用浏览器配置。Windows 为 %LOCALAPPDATA%\\GTIIT-Codex\\Moodle，macOS 为 ~/Library/Application Support/GTIIT-Codex/Moodle。插件不会向聊天发送登录或同步指令。首次连接会注册当前用户的 gtiit-studio 回调协议。Windows 使用 HKCU 注册表，macOS 使用本地回调 App 并交给 `host/auth-callback.mjs`。回调程序仅向插件临时监听的本机回环端口转发，插件校验站点和本次请求并向 Moodle 验证。若回调被阻止，插件无法取得会话，请勿手动复制回调地址。

插件不保存密码或 Cookie。Windows 会话令牌及必要的个人资料使用当前用户 DPAPI，macOS 使用用户钥匙串保护的 AES-GCM 密钥加密，保存在平台数据目录的 auth/session.dat，可在重启后复用。退出登录会清除本地插件会话，专用窗口的学校登录状态由浏览器单独管理。

## WeBWorK、日程与数据边界
插件核对 Moodle 账号，从课程活动进入 WeBWorK，验证课程路径中的八位编号，只读取可见的开放作业名称与截止时间。核对结果在内存中去重合并，显示在总览与日程。读取失败时保留 Moodle 日程和仍有效的核对记录，详见日程提示。插件不写入真实日历，不提交作业。

## 学习与 PDF
学习页支持订阅资料、复制学习或讲义提示词、错题复习，以及把已有讲义正文在本机导出为 PDF。讲义回复生成后，将正文粘贴到「从已有讲义正文导出 PDF」区域即可保存并打开本地 PDF。PDF 只处理你粘贴的文字，不上传内容。

课程、学情、订阅、下载库、邮件与设置沿用移植自 5d8a0f8 的服务。所有真实 Moodle 数据、账号与凭据不得提交到仓库。

## 安装与测试

需要 Windows 或 macOS（Apple Silicon/ARM）、Node 24（PATH 中的 `node`）及支持插件的 Codex 桌面版。Moodle 与 Student 还需要默认 Edge 或 Chrome，以及本机 Codex 运行时中的 playwright-core。macOS 的 Safari 不用于此自动化流程。请在本目录打开终端，执行以下命令安装或升级。

```powershell
codex plugin marketplace add .
codex plugin add gtiit-studio@gtiit-embedded-local
```

## 开发和打包

在本目录用合成数据运行离线测试。

```powershell
node plugins/gtiit-studio/base/scripts/check-powershell-encoding.mjs
node --test plugins/gtiit-studio/base/test/*.test.mjs embedded.test.mjs
```

从仓库根目录导出独立 ZIP，仅包含此目录下已提交的文件。

```powershell
git archive --format=zip --prefix=gtiit-codex-1.3.1/ -o gtiit-codex-1.3.1.zip HEAD:codex-embedded
```

根目录的 DSH 安装包、插件清单和版本号独立维护。Codex 运行所需的移植代码位于 `plugins/gtiit-studio/base`，不依赖仓库外层文件。React 与 React DOM 的许可文件位于 `plugins/gtiit-studio/host`。

