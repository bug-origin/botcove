# 文档索引

## 使用与开发

- [项目介绍与快速开始](../README.md)
- [贡献与验证指南](../CONTRIBUTING.md)
- [故障排查与数据恢复](troubleshooting.md)
- [安全边界与漏洞报告](../SECURITY.md)
- [构建与发布](releasing.md)

## 架构与扩展

- [整体架构](architecture.md)：模块职责、数据流和运行边界。
- [本地 Agent 适配器开发指南](agent-adapters.md)：如何通过 `AgentAdapterRegistry` 接入更多本地 CLI Agent。
- [持续工作架构](super-agent.md)：目标、执行、委托、记忆、共同事实和交付验收。
- [Bot 工作区工具](bot-tools.md)：主会话查询、群组与成员管理工具的职责和权限边界。
- [提示词与工具定义](prompts.md)：运行源码入口及修改方式。
- [Claude Code 接入](claude.md)：CLI 配置、会话与权限适配。
- [原生提问与权限交互](native-interactions.md)：请求、审批、失效与历史。
- [动态卡片与渲染](dynamic-rendering.md)：协议、宿主操作和验证。
- [UI 协议参考](../packages/shared/ui-contract/README.md)：Schema、组件和示例。

## 版本说明

- [v1.0.4](releases/v1.0.4.md)
- [v1.0.3](releases/v1.0.3.md)
- [v1.0.2](releases/v1.0.2.md)
- [v1.0.1](releases/v1.0.1.md)
- [v1.0.0](releases/v1.0.0.md)

文档描述已实现行为。版本是否已公开、可下载的安装包及校验和，以 [GitHub Releases](https://github.com/bug-origin/botcove/releases) 为准。
