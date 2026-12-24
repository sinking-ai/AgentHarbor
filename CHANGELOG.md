# AgentHarbor 更新记录 · Changelog

[GitHub Releases](https://github.com/sinking-ai/AgentHarbor/releases) · [发布流程 / Release process](docs/operations/03_release.md)

## [0.1.42](https://github.com/sinking-ai/AgentHarbor/releases/tag/v0.1.42) · 2026-12-24

- **用量窗口重做**。点「Token」或「费用」就能切换图表，悬停某天可看各智能体的用量。只有一台主机时不再显示环境列表，读取时也不再显示「不可用」。
- **打开更快**。窗口会先显示上次的结果，再在后台更新。当天第一次之后，读取时间约缩短一半。
- **用量统计自动恢复**。统计工具更新到一半被打断后，用量窗口不再一直显示「无法读取用量」。下次打开或刷新时会自动重装。

### English

The usage window has a new layout. Click the token or cost total to switch the chart, and hover over a day to see each agent's share. With a single host there is no environment list, and totals no longer read **N/A** while they load. The window opens with the last result and updates it in the background. After the first report of a day, reading takes about half as long.

If an update of the usage tool was cut short, the usage window no longer stays on **Could not read usage**. The next time you open or refresh it, AgentHarbor reinstalls the tool.

## [0.1.41](https://github.com/sinking-ai/AgentHarbor/releases/tag/v0.1.41) · 2026-12-24

- **用量面板**。点击左下角的百分比，就能看到每个账号的会员类型、各项额度和距重置的时间，不用再逐个展开。点百分比可切换剩余和已用。
- **用得太快会提醒**。进度条上的刻度表示匀速使用时此刻应到的位置。按目前的平均速度会明显早于重置用完时，会显示预计还能用多久。
- **切换账号**。同一服务商登录了多个账号时，在账号卡片右上角的菜单里选择下一次发送用哪个，或设置触及额度时的备用账号。
- **入口合并**。用量窗口里的「上游供应商额度」标签页已去掉，额度统一在左下角查看。以前靠电脑端这个标签页查看其他 CodexBar 账号的，请直接使用 CodexBar。手机端不变。

### English

Click the percentage at the bottom left to see the plan, every quota and the time until reset for each account, with nothing to expand. Click a percentage to switch between remaining and used. A mark on each bar shows where even use would be by now, and a warning estimates when a quota runs out if the average pace so far would use it up well before it resets.

With several accounts for one provider, use the menu on an account's card to pick it for your next message or as the backup when a chat hits its limit. The provider quota tab is gone from the usage window on desktop and web, because quotas now live in one place. If you used it for other CodexBar accounts, open CodexBar itself. The mobile app is unchanged.

## [0.1.40](https://github.com/sinking-ai/AgentHarbor/releases/tag/v0.1.40) · 2026-12-23

- **审查报告**。团队审查页直接列出代码审查和测试覆盖的全部发现，做决定前不用再翻会话记录。以前这里只显示每个智能体的开场白。
- **等待提示**。智能体在等你批准命令或回答问题时，对应阶段会直接标明，不再显示「运行中」。窄窗口里阶段卡片的文字不再溢出。
- **审查少打扰**。审查代码和测试的两个智能体改用 Auto 模式，常规命令大多不用你批准。修复代码的智能体仍会逐项询问。Claude 和不支持 Auto 的服务商仍可能询问。没有改过的审查模板会自动换新；如果有旧版本留下的未完成审查，先完成或取消它，再启动新的。
- **权限上限**。单位策略限制了权限模式时，工作流里的智能体会自动降到允许的上限，不再启动失败。
- **一键开启**。团队模式可以在自己的窗口里开启，不用先去「设置 → 实验功能」。
- **名称统一**。网页版、桌面版、移动端、服务端提示和使用文档统一叫 AgentHarbor。
- **命令改名**。命令现在叫 `agentharbor`。以前装好的 `agentvela` 照常使用，也会跟着更新和卸载。更新后想用新名字，运行一次 `agentvela install`。桌面版用户在「设置 → 关于」里点一次安装。
- **界面语言**。团队模式的文字补上德语、西班牙语、法语、日语、韩语、巴西葡萄牙语、俄语和瑞典语。

### English

The team review page now lists every finding from both reports above the decision. It used to show only each agent's opening sentence. A stage says when its agent waits for your approval or answer instead of **Running**, and stage cards no longer overflow in a narrow window. Turn on team mode from its own dialog instead of **Settings → Labs**. The web app, desktop app, mobile app, server messages and user guides now say AgentHarbor throughout.

The two review agents now run in **Auto**, so most routine commands no longer wait for you. The agent that makes fixes still asks, and so may Claude and providers without Auto. An unedited review template updates itself, but finish or cancel any review left open by an older version before you start a new one. When a managed policy caps the permission mode, workflow agents now start at the cap instead of failing.

The command is now `agentharbor`. An `agentvela` you installed earlier keeps working, updating and uninstalling. To get the new name after updating, run `agentvela install` once, or choose **Install** in **Settings → About** in the desktop app. Team mode is now translated into German, Spanish, French, Japanese, Korean, Brazilian Portuguese, Russian and Swedish.

## [0.1.39](https://github.com/sinking-ai/AgentHarbor/releases/tag/v0.1.39) · 2026-12-22

- **Mac 安装包**。Apple 芯片的 Mac 可以直接下载桌面版和 `agentvela` 命令行，不用再自己构建。应用没有经过 Apple 公证，第一次打开时请按[安装说明](docs/user/install.md#mac-app)放行。
- **团队模式**。先在「设置 → 实验功能」启用工作流，再点击侧栏搜索框旁的「团队模式」。选择项目、Git 版本和每个角色的模型，就能启动团队审查，并在任务面板查看进度。只有你批准后才开始修复。
- **团队审查排队**。等待你决定的审查不再占用位置，同一主机上其他项目的审查可以继续。应用更新模板后，没有改过的旧模板会自动换新，改过的文件会保留。
- **下载和反馈**。不再指向上游。启动失败页和「排查 issue」会把问题提交到 AgentHarbor。SSH 远程安装、命令行更新和安装脚本不会再装上 AgentVela 的程序。
- **数据目录**。从源码运行的命令行、SSH 远程主机和 WSL 默认使用 `~/.agentharbor`，不再打开 AgentVela 的 `~/.agentvela`。旧目录里的内容不会被移动或删除。需要里面的会话时，在那台机器上运行 `agentvela serve --base-dir ~/.agentvela`。
- **开发数据**。`pnpm run dev` 把开发数据单独存放在 `~/.agentharbor/dev`。想在网页版继续原来的会话，请加上 `--home-dir ~/.agentharbor`，或双击 `AgentHarbor.command`。重建或修改开发数据库的脚本会拒绝操作 `~/.agentharbor` 的正式数据库。
- **主机资源**。在 Mac 上，同一个磁盘一分钟只查一次。在有 3 个卷的 Mac 上，刷新 8 次启动的进程从 56 个降到 14 个。合计的磁盘空间最多会晚一分钟更新。
- **工作流技能**。技能文档改为使用 `~/.agentharbor/workflows/` 和 AgentHarbor 自己的命令。以前复制过这份技能的，请重新复制一次。

桌面版已有的项目和会话无需迁移。通过 SSH 连接 Linux 主机时，需要[自己构建命令行包](docs/user/remote-access.md#desktop-managed-ssh)，本版只附带 Mac 的文件。

### English

Apple silicon Macs can now download the desktop app and the `agentvela` command instead of building them. Apple has not notarized the app, so allow its first launch as described in the [install guide](docs/user/install.md#mac-app).

Turn on Workflows in **Settings → Labs**, then start a team review with **Team mode** beside sidebar search. Choose a model per role, track each stage and approve fixes after both reports arrive. A review waiting for your decision no longer holds up other projects on the same host. When an update ships a newer template, the next launch replaces a copy you have not edited.

Startup failures and **Triage an issue** now file reports with AgentHarbor. SSH setup, `agentvela update` and the install scripts no longer install AgentVela builds. The CLI run from source, SSH hosts and WSL default to `~/.agentharbor`. Nothing in `~/.agentvela` is moved or deleted. To reach sessions stored there, run `agentvela serve --base-dir ~/.agentvela` on that machine.

`pnpm run dev` keeps development data in `~/.agentharbor/dev`. To continue your conversations in the browser, add `--home-dir ~/.agentharbor` or double-click `AgentHarbor.command`. Scripts that rebuild or edit a development database refuse the live one. **Host resources** queries each disk once a minute on a Mac, so eight refreshes with three volumes start 14 processes instead of 56, and the combined disk space can lag by up to a minute. The workflow skill now names AgentHarbor's own folder and command. If you copied it before, copy it again.

The desktop app's projects and conversations need no migration. This release attaches files for Macs only, so SSH to a Linux host needs a [CLI archive you build yourself](docs/user/remote-access.md#desktop-managed-ssh).

## [0.1.38](https://github.com/sinking-ai/AgentHarbor/releases/tag/v0.1.38) · 2026-12-22

- **核对目录**。悬停在项目名上查看完整文件夹路径，悬停在会话上查看项目目录或独立工作树路径，方便区分同名项目。
- **批量折叠**。在「分组」视图里，一键折叠或展开当前主机下列出的项目。「无项目」保持原状，当前会话仍然可见。
- **浏览长列表**。每次最多展开 25 条，显示已展开数量和已加载总数。修复折叠时漏算当前会话的问题。
- **触屏操作**。增加侧栏顶部按钮与视图切换栏之间的间距，减少点击「新建会话」时误切视图的情况。

已有项目、会话和排序设置无需迁移。本次仅发布源码。

### English

Hover over projects and conversations to verify folder and worktree paths. Collapse or expand the listed projects per machine without affecting **No project**. Large folders now reveal up to 25 additional conversations at a time and show the visible and loaded counts. Collapsed counts include the current conversation. On touchscreens, the New thread button has more space above the view switcher. This release ships source only.

## [0.1.37](https://github.com/sinking-ai/AgentHarbor/releases/tag/v0.1.37) · 2026-12-22

- **钥匙串**。没有连接目录且没有旧连接需要迁移时，桌面端跳过安全存储检查。已保存的远程凭据仍需解密。
- **启动反馈**。启动超过约 1 秒时显示状态，超过 8 秒时提醒检查系统弹窗。数据库升级期间优先显示实际进度。
- **Mac 打包**。显式要求签名时，打包流程会检查应用标识和 Apple 签名。普通本地构建仍使用临时签名，更新后 macOS 可能再次要求授权。

无需重新导入会话。本次仅发布源码。

### English

Local-only startup skips the connection store's Keychain check when there is nothing to migrate. Slow launches show a status message while database progress takes priority. Signed macOS builds now verify the bundle identity and Apple signature. Local ad hoc builds can still prompt after updates. This release ships source only.

## [0.1.36](https://github.com/sinking-ai/AgentHarbor/releases/tag/v0.1.36) · 2026-12-22

首个公开源码版。沿用应用已有版本号，以下改动汇总了公开前的开发工作。

- **首次启动**。先选语言，再配置 Agent、确认是否导入项目。中途退出可以继续，跳过导入不会创建项目。
- **项目和会话**。新配置默认按文件夹分组，同名项目显示父目录。「无项目」单独展示，已收尾的会话仍可查找。项目默认按最近一条用户消息排序，选择器置顶不再干扰侧栏顺序。已有用户保留自己的分组和排序设置。
- **用量**。侧栏显示当前供应商额度，可通过 CodexBar 查询不同主机上的账号余额和重置时间。可用字段取决于供应商。
- **多 Agent 协作**。支持跨仓库委派和独立工作树审查。团队审查模板会等待用户确认，再启动实现任务。
- **桌面体验**。增加灯塔图标、独立数据目录和本地化文件夹选择器，改进窄窗口里的聊天、设置和用量导航。

本版仅发布源码。个人会话、账号、配置和本机安装包均不随源码分发。自行构建的 Mac 应用在更新后可能再次请求钥匙串访问权限。

### English

This first public source release keeps the existing app version. It adds language-first setup, optional project import, folder-based grouping for new profiles, and conversation-based project sorting independent of picker pins. It also includes provider quotas, multi-repository delegation, a review workflow with an approval step, and improved desktop localization and narrow-window navigation.

Existing profiles keep their preferences. Build the macOS app locally using the [setup guide](README.md#releases). A rebuilt app may ask for Keychain access again.
