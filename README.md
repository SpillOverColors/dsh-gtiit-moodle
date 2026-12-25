# GTIIT Moodle

在 **DeepSeek Harness（DSH）** 或 **Codex** 里查看广东以色列理工学院的课程、作业截止时间和出勤记录。两个版本随同一个 Release 提供。

<table>
  <tr>
    <th width="50%">DeepSeek Harness</th>
    <th width="50%">Codex</th>
  </tr>
  <tr>
    <td align="center">Windows · macOS</td>
    <td align="center">Windows · macOS</td>
  </tr>
  <tr>
    <td align="center" valign="top">
      <!-- download:dsh -->
      <a href="https://github.com/zyn3036501997-del/dsh-gtiit-moodle/releases/download/v1.3.1/dsh-gtiit-moodle-1.3.1.zip"><img src="./.github/downloads/dsh.svg" width="174" alt="下载 DSH 版 ZIP"></a><br>
      <a href="https://github.com/zyn3036501997-del/dsh-gtiit-moodle/releases/tag/v1.3.1">v1.3.1</a> · <a href="https://github.com/zyn3036501997-del/dsh-gtiit-moodle/releases/download/v1.3.1/dsh-gtiit-moodle-1.3.1.zip.sha256.txt">SHA-256</a>
      <!-- /download:dsh -->
    </td>
    <td align="center" valign="top">
      <!-- download:codex -->
      <a href="https://github.com/zyn3036501997-del/dsh-gtiit-moodle/releases/download/v1.3.1/gtiit-codex-1.3.1.zip"><img src="./.github/downloads/codex.svg" width="174" alt="下载 Codex 版 ZIP"></a><br>
      <a href="https://github.com/zyn3036501997-del/dsh-gtiit-moodle/releases/tag/v1.3.1">v1.3.1</a> · <a href="https://github.com/zyn3036501997-del/dsh-gtiit-moodle/releases/download/v1.3.1/gtiit-codex-1.3.1.zip.sha256.txt">SHA-256</a>
      <!-- /download:codex -->
    </td>
  </tr>
</table>

按桌面应用选择一个版本，**完整解压 ZIP** 后再安装。Source code 不含双击安装入口。[查看所有版本](https://github.com/zyn3036501997-del/dsh-gtiit-moodle/releases)

## 安装和首次登录

### DeepSeek Harness

1. 先启动一次 DeepSeek Harness，等桌面配置初始化后完全退出。
2. **Windows** 用户双击 `Install-DSH.cmd`。**macOS** 用户安装 Node.js 18 或更高版本，在解压目录打开终端，运行 `node install.mjs --force`。
3. 重开 DSH，在插件中心确认 GTIIT 已启用，点击侧栏的 **GTIIT**。用学校邮箱和 Moodle 密码登录。若账号仅支持 Office 365 单点登录，DSH 的密码登录将不可用。Windows 用户可使用 Codex 版。
4. 需要查看 GPA 和出勤时，点击 **连接门户**，在 GTIIT 面板右侧的内置浏览器登录。完成后直接在同一页面点 **读取最新门户数据**。Moodle 登录、课程链接和 DDL 链接也会在面板右侧打开，不再切换到外部页面。

**已有 Vibe Study？** 默认安装会同时更新 GTIIT 和随包的 Vibe Study。若要保留现有版本，请按解压目录中的 README 单独安装 GTIIT。首次使用 Vibe Study 前，先在 DSH 中运行 `/learn`。

### Codex

1. 安装支持插件的 Windows 版 Codex 和 Node.js 24。将默认浏览器设为 Edge 或 Chrome。
2. 将整个解压目录放在固定位置，双击 `Install-Codex.cmd`。**安装后请保留这个目录**，Codex 会把它作为本地插件市场。
3. 重启 Codex，新建对话，输入 **启动 GTIIT 插件**。点击 **连接 GTIIT Moodle**，在弹出的专用窗口完成学校登录和多因素验证。如出现「打开应用」，确认后回到面板。
4. 首次查看出勤时，点 **连接 Student**，在独立窗口登录。首次完整读取后，启动插件时只读取 Student 本地记录。要获取新数据，请点 **刷新 Student**。

[Codex 手动安装与登录说明](./codex-embedded/README.md) · [DSH 功能介绍](./INTRODUCTION.md)

## 1.3.1 Codex 版支持范围

Codex 版是独立的 Windows / macOS Codex 插件，与 DSH 版共用本次 `1.3.1` 发布版本号。当前已支持：

- Codex 插件面板启动，以及 Moodle 课程、课程资料、下载库、订阅和自动下载。
- Moodle 日程、DDL 筛选、忽略 / 恢复、`.ics` 导出和学情分析。
- Moodle 官方登录和 MFA。Moodle 与 WeBWorK 共用同一个默认 Edge / Chrome 专用窗口。
- 登录后自动读取 WeBWorK，也可以在「日程」手动点击「刷新 WeBWorK」。只读取可见的 Open Assignments 截止时间，按课程号核对后合并到日程。
- Student GPA、学分、排名和出勤。每周核对每门课实际列出的 L / T / Lab / Workshop 分类及实到、应到次数。
- Student 完整数据使用 Windows DPAPI 加密保存在本机。冷启动读取本地记录，只有「刷新 Student」才重新访问门户。
- 学情分析、错题复习、教师反馈、Review PDF、资料学习交接和 Windows 本机 Outlook 邮件摘要。

## 两个版本的差异

| 功能 | DSH 1.3.1 | Codex 1.3.1 |
| --- | --- | --- |
| 运行平台 | DeepSeek Harness，Windows / macOS | Codex，Windows / macOS |
| Moodle 登录 | DSH 登录流程 | 默认 Edge / Chrome 专用窗口 |
| WeBWorK | 从对应 Moodle 课程入口自动核对 | 同一专用窗口自动读取，也可手动刷新 |
| Student | DSH 门户流程 | 外部 Edge / Chrome，DPAPI 本地缓存 |
| 讲义回复导出 PDF | 支持 | 尚未包含此功能 |
| Outlook 摘要 | Windows 支持 | Windows 本机流程支持 |
| 安装方式 | DSH 安装器 / DSH CLI | Codex 本地插件市场 |
| Vibe Study | 完整发布包可随包安装 | 不包含 DSH 的独立 Vibe Study 安装包 |

Codex 1.3.1 支持 Windows 和 macOS，不使用 DSH 内置浏览器、DSH 插件安装器或 DSH 插件中心。两个版本都不会代交 WeBWorK 作业、写入真实日历或绕过学校登录、验证码和权限检查。

DSH 1.3.1 延续 DSH 1.3.0，主要新增 **WeBWorK 截止时间核对、课程号精确匹配、部分读取和登录失败保护，以及已完成 GTIIT 讲义回复导出本地 PDF**。原有的 GPA、出勤、课程资料、订阅、DDL、错题复习、Outlook 摘要和 AI 学习功能继续保留。

## 日常使用

| 想做什么 | 操作 |
| --- | --- |
| 看这周要交什么 | 在「日程」按课程筛选作业、测验和考试，按北京时间查看截止时间。可导出 `.ics` 文件，自行导入日历。 |
| 核对 WeBWorK | DSH 进入「日程」后通过内置浏览器核对。Codex 登录或恢复 Moodle 会话后自动核对，也可以点「刷新 WeBWorK」。 |
| 下载课程资料 | 在「订阅」勾选需要的资料组，在「下载库」打开文件。想持续跟进某章，勾选「自动订阅本节新增资料组」。 |
| 看错题与反馈 | 在 Moodle 已允许查看反馈的前提下，打开 Review PDF，结合教师批注进行错题复习。 |
| 导出 DSH 讲义 | 用 GTIIT 创建讲义，等回复生成完毕，点「导出讲义 PDF」。本机需安装 Chrome、Edge 或 Chromium。 |
| 看学校邮件 | Windows 上可读取本机 Outlook 邮件并生成摘要。macOS 版不提供该入口。 |

### 订阅会下载哪些文件？

已订阅资料的自动同步固定开启，只检查已选范围内的新增和更新文件，不会擅自按教授、格式或文件类型筛选。可以单独取消某个资料组，关闭规则也不会取消现有订阅。旧版中整节资料组全部勾选的记录会迁移为持续规则。只选了部分资料组的章节保留原选择。

## 常见问题

**进入 Moodle 了，为什么 Codex 面板还在等？**

请回到插件打开的专用浏览器窗口，检查是否需要确认「打开应用」。面板要收到本机回调才会完成连接。请求过期后重新点「连接 GTIIT Moodle」，无需复制登录链接到聊天。

**为什么 Student 出勤和网页不同？**

先看上次更新时间。Codex 的普通「刷新」只更新 Moodle。点击「刷新 Student」后，插件逐周核对每门课实际列出的课型和实到、应到次数。读取不完整时保留上次完整记录。DSH 重启后如需重新验证，请在内置浏览器登录门户。

**日程里没有某项 WeBWorK 作业怎么办？**

先从 Moodle 对应课程进入 WeBWorK，核对作业是否开放、是否有明确的截止时间。课程编号无法匹配或页面没有加载完整时，以课程原页为准。插件不会把开放时间当成截止时间，也不会代交作业。

## 隐私与数据

- **DSH** 可选择把 Moodle 凭据保存在本机凭据库。Student 离线快照以明文保存在本机设置文件中，包含成绩、学分及出勤摘要，可在设置中清除。
- **Codex** 使用 Windows DPAPI 加密保存 Moodle 会话和 Student 完整记录。浏览器单独管理网页登录状态。断开 Student 后本地记录仍会保留。
- **邮件与学习资料** 使用 DSH 模型生成简报或发起学习时，选中的内容可能由当前配置的模型服务处理。请先核对要交给模型的内容。请勿在 Issue、聊天或日志中公开验证码、登录回调链接、凭据或个人成绩。

## 版本与源码

DSH 从 [v1.2.0](https://github.com/zyn3036501997-del/dsh-gtiit-moodle/releases/tag/v1.2.0) 起支持 macOS，[v1.3.1](https://github.com/zyn3036501997-del/dsh-gtiit-moodle/releases/tag/v1.3.1) 统一提供 DSH 和 Codex 安装包。DSH 源码位于仓库根目录，Codex 源码位于 [codex-embedded](./codex-embedded/)。

本项目是面向 GTIIT 学生的第三方插件，与学校及各平台官方无隶属关系。成绩、出勤和截止时间以学校系统为准。感谢 [dsh-xmum-moodle](https://github.com/Langlijun666/dsh-xmum-moodle) 提供开源参考。项目采用 [MIT 许可](./LICENSE)。

