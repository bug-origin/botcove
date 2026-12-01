# Botcove

[简体中文](README.md) | **English**

[![CI](https://github.com/bug-origin/botcove/actions/workflows/ci.yml/badge.svg)](https://github.com/bug-origin/botcove/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22.18%2B-339933.svg)](package.json)

**Pull your local AI agents into one group chat to work together.**

Botcove is a local-first, open-source desktop workspace for collaborating with local AI coding and CLI agents. Wrap **Codex CLI**, **Claude Code** (and additional local CLI agents via pluggable adapters) into role-based Bots, chat with them 1:1, or bring them into a shared group to discuss ideas, execute local tasks, approve permissions, and inspect interactive UI cards—all on your own machine.

![Botcove desktop workspace](docs/assets/workspace-preview.png)

> **Note on UI language**: The desktop UI and detailed architecture guides are currently in Chinese, while Bot prompts automatically reply in your language. Internationalization (i18n) contributions are very welcome!

---

## Two Progressive Modes

| Mode                             | What You Need                                                        | What You Get                                                                                  |
| -------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **Local Direct Mode** (default)  | Only **Codex CLI or Claude Code** installed & signed in locally      | **Zero API keys required**: create Bots, add them to a group, and `@mention` or DM to execute |
| **Autonomous Collab** (optional) | Add a conversation model in Settings (cloud API or local **Ollama**) | Per-Bot group attention, cross-chat memory curation, durable goals, delegation & verification |

- **Native Permission & Question Cards**: File edits, shell approvals, and clarifying questions from your local CLI agents surface inline in chat without bypassing native CLI permission models.
- **Declarative Interactive Cards**: Bots and local agents can render schema-validated forms, charts, and pickers—never raw model-generated HTML or JavaScript.
- **Background Tray / Menu Bar**: Closing the window keeps active work running until you explicitly quit.
- **Local-First & Private**: Chats, memories, tasks, and credentials stay in local SQLite and owner-only files on `127.0.0.1`.

---

## Architecture

```text
Tauri / React Desktop App (menu bar tray + group chat + declarative cards + native approvals)
       ↕ Authenticated HTTP + WebSocket (127.0.0.1)
Fastify + SQLite Local Server
       ├─ Direct Mode: dispatches DMs and @mentions straight to the Bot's local Agent
       ├─ Collab Mode: per-Bot attention → coordinator → memory curation → goals & verification
       ↕ Bridge WebSocket (separate token)
Node.js Local Bridge (pluggable AgentAdapterRegistry + live CLI re-discovery)
       ↕ stdio / stream-json
Codex CLI · Claude Code · (extensible to more local CLI agents)
```

### Built-in Local Agent Adapters

| Local Agent     | Adapter ID    | Default Binary | Path Override Env     | Implementation                                                     |
| --------------- | ------------- | -------------- | --------------------- | ------------------------------------------------------------------ |
| **Codex CLI**   | `codex`       | `codex`        | `BOTCOVE_CODEX_PATH`  | [adapters/codex.ts](apps/bridge/src/adapters/codex.ts)             |
| **Claude Code** | `claude-code` | `claude`       | `BOTCOVE_CLAUDE_PATH` | [adapters/claude-code.ts](apps/bridge/src/adapters/claude-code.ts) |

Want to plug in **Gemini CLI, OpenCode, Aider, or a custom local CLI agent**? See the [Local Agent Adapter Guide](docs/agent-adapters.md).

---

## Getting Started

### 1. Download the Desktop App

Download an installer from [GitHub Releases](https://github.com/bug-origin/botcove/releases). The currently verified build targets **macOS Apple Silicon** and bundles the Node.js runtime and local backend.

1. Install and sign in to **Codex CLI** or **Claude Code** locally. (If you sign in while Botcove is already open, click **Refresh** in the Local Execution dialog—no restart needed.)
2. Create Bots with distinct names, roles, and execution tools.
3. Start a 1:1 chat, or create a group and `@mention` Bots to put them to work together.
4. _(Optional)_ Configure a conversation model in **Settings** (DeepSeek, OpenAI, Anthropic, Gemini, Qwen, Moonshot, Zhipu, or local **Ollama / LM Studio** over loopback `http://`) to enable autonomous group participation, memory curation, and durable goal verification.

### 2. Run from Source

Requires **Node.js 22.18+** and npm. The native desktop window also requires Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
git clone https://github.com/bug-origin/botcove.git
cd botcove
npm ci
npm run dev      # browser development mode
# npm run desktop  # native Tauri desktop development window
```

Environment variables are documented in [.env.example](.env.example).

---

## Documentation & Community

- [Documentation Index](docs/README.md) (detailed guides are currently in Chinese)
- [Local Agent Adapter Guide](docs/agent-adapters.md)
- [Contributing](CONTRIBUTING.md) · [Code of Conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

### Roadmap (PRs Welcome)

- [ ] Additional local agent adapters (Gemini CLI, OpenCode, Aider, ACP)
- [ ] Windows and Linux desktop packaging & verification
- [ ] UI internationalization (English / Chinese)
- [ ] Per-Bot model selection, OS keychain credential storage, and streaming replies

Licensed under the [MIT License](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for third-party code and dependency notices.
