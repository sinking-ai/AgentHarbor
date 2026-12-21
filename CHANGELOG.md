# AgentHarbor 更新记录 · Changelog

[GitHub Releases](https://github.com/sinking-ai/AgentHarbor/releases) · [发布流程 / Release process](docs/operations/03_release.md)

## Unreleased · 待发布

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
