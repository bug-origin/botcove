# Botcove

**简体中文** | [English](README.en.md)

[![CI](https://github.com/bug-origin/botcove/actions/workflows/ci.yml/badge.svg)](https://github.com/bug-origin/botcove/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22.18%2B-339933.svg)](package.json)

**在本地把你的 AI Agent 拉进同一个群里一起干活。**

Botcove 是一个本地优先（Local-First）的开源桌面协作应用。你可以把本机已安装的 **Codex CLI**、**Claude Code**（以及未来通过适配器扩展的更多本地 CLI Agent）各自包装成不同角色的 Bot，拉进私聊或同一个协作群组里——讨论方案、分工读写文件、跑命令、审批权限、展示交互式卡片，全在一个桌面窗口内完成。

![Botcove 桌面协作界面](docs/assets/workspace-preview.png)

---

## 两种使用模式，零门槛起步

| 模式                     | 前置准备                                               | 适合场景                                                                           |
| ------------------------ | ------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| **本地直连模式**（默认） | 仅需本机已安装并登录 **Codex CLI 或 Claude Code**      | **零 API Key 起步**：创建 Bot 拉进群，直接私聊或 `@Bot` 下达任务，支持权限审批卡片 |
| **自主协同模式**（可选） | 在「设置」中补充对话模型（支持云端 API 或本机 Ollama） | 解锁多 Bot 自主判断插话、跨对话长期记忆整理、持久目标、同事委托与证据验收          |

- **原生权限与交互卡片**：本地 Agent 的命令/文件审批与澄清提问直接以系统卡片呈现在原群聊中，支持原生自动模式与逐次确认，绝不绕过本机 CLI 权限边界。
- **动态声明式 UI 卡片**：Bot 和本地 Agent 可输出经 Schema 校验的交互表单、图表与选择卡片（不执行模型生成的 HTML/JS）。
- **常驻菜单栏 / 托盘**：关闭窗口后后台持续运行与跟进任务，直到你明确退出。
- **数据完全留在本机**：聊天记录、记忆、任务与凭据均以受限权限存储在本地 SQLite 与应用目录中，HTTP 服务仅监听 `127.0.0.1`。

---

## 整体架构

```text
Tauri / React 桌面端（原生菜单栏 + 群聊 + 动态卡片 + 原生权限审批）
       ↕ HTTP + 认证 WebSocket (127.0.0.1)
Fastify + SQLite 本地服务
       ├─ 本地直连模式：直接将私聊 / @提及 派发至对应本地 Agent
       ├─ 自主协同模式：每 Bot 独立注意力 → 主会话协调 → 记忆整理 → 目标与交付验收
       ↕ 独立凭据 Bridge WebSocket
Node.js Local Bridge（可插拔 AgentAdapterRegistry + 热刷新本机 CLI）
       ↕ stdio / stream-json
Codex CLI · Claude Code · （可扩展更多本地 CLI Agent）
```

### 已内置的本地 Agent 适配器

| 本地 Agent      | 适配器 ID     | 默认命令 | 自定义路径变量        | 实现位置                                                           |
| --------------- | ------------- | -------- | --------------------- | ------------------------------------------------------------------ |
| **Codex CLI**   | `codex`       | `codex`  | `BOTCOVE_CODEX_PATH`  | [adapters/codex.ts](apps/bridge/src/adapters/codex.ts)             |
| **Claude Code** | `claude-code` | `claude` | `BOTCOVE_CLAUDE_PATH` | [adapters/claude-code.ts](apps/bridge/src/adapters/claude-code.ts) |

想接入 **Gemini CLI、OpenCode、Aider 或自定义本地 Agent**？请参阅 [本地 Agent 适配器开发指南](docs/agent-adapters.md)。

---

## 快速开始

### 1. 下载桌面安装包

从 [GitHub Releases](https://github.com/bug-origin/botcove/releases) 下载安装包（当前已验证的官方安装包为 **macOS Apple Silicon**，已包含内嵌 Node.js 运行时与本地服务）。

1. 确保本机已安装并登录 **Codex CLI** 或 **Claude Code**（如果打开应用后才完成登录，可在「本地执行」弹窗点击 **重新检测本机 Agent**，无需重启）。
2. 创建 Bot，填写名称与职责，选择对应的本地执行工具。
3. 直接开始私聊，或创建群组把多个 Bot 拉到一起，使用 `@名称` 分配工作。
4. （可选）在「设置」中配置对话模型（支持 DeepSeek、OpenAI、Anthropic、Gemini、通义千问、Moonshot、智谱，以及本机 **Ollama / LM Studio** 等 loopback `http://` OpenAI 兼容服务），升级为多 Bot 自主群聊、记忆整理与目标验收模式。

### 2. 从源码运行

需要 **Node.js 22.18+** 与 npm；启动桌面窗口还需要 Rust 与 [Tauri 前置工具链](https://v2.tauri.app/start/prerequisites/)。

```sh
git clone https://github.com/bug-origin/botcove.git
cd botcove
npm ci
npm run dev      # 浏览器开发模式
# npm run desktop  # 启动 Tauri 原生桌面开发窗口
```

环境变量模板见 [.env.example](.env.example)。

---

## 文档与社区

- [文档索引](docs/README.md)：架构、持续工作、提示词、动态卡片与故障排查
- [本地 Agent 适配器开发指南](docs/agent-adapters.md)：如何把新的本地 CLI Agent 拉进 Botcove
- [贡献指南](CONTRIBUTING.md) · [行为准则](CODE_OF_CONDUCT.md) · [安全说明](SECURITY.md) · [更新日志](CHANGELOG.md)

### 开源路线图（欢迎 PR）

- [ ] 更多本地 Agent 适配器（Gemini CLI、OpenCode、Aider、ACP）
- [ ] Windows 与 Linux 安装包构建和验证
- [ ] 界面多语言国际化（English / 简体中文）
- [ ] 按 Bot 独立配置对话模型、系统钥匙串（Keychain）存储与流式回复

项目采用 [MIT License](LICENSE)，第三方代码与依赖许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
