# Changelog

All notable changes to **Botcove** are documented here. Detailed per-version release notes also live in [docs/releases/](docs/releases/).

## [Unreleased]

### Changed

- Rebranded the project, workspace packages (`@botcove/*`), Tauri crate (`botcove-desktop`), environment variables (`BOTCOVE_*`), and application identifier (`com.botcove.desktop`) to **Botcove**.
- Enabled **Local Direct Mode** out of the box: users can create Bots, pull local CLI agents into groups, and dispatch work via DM or `@mention` without first configuring a conversation model API key. Configuring a conversation model seamlessly upgrades to autonomous multi-Bot collaboration, memory curation, and durable goal verification.
- Refactored `apps/bridge` around a pluggable `AgentAdapterRegistry` (`apps/bridge/src/adapters/`) for Codex CLI, Claude Code, and future community adapters.
- Eliminated N+1 queries inside `store.snapshot()`, added targeted point-query methods across hot server paths, and coalesced rapid WebSocket invalidation broadcasts.
- Added Anthropic prompt caching (`cache_control: ephemeral`), configurable model timeout (`BOTCOVE_MODEL_TIMEOUT_MS`, default 60s), loopback `http://` support for local OpenAI-compatible servers (Ollama, LM Studio, vLLM), and Git worktree cleanup helpers.

### Added

- Live local CLI re-discovery via `POST /api/bridges/refresh` and a refresh button in the Local Execution dialog—no app restart needed after installing or signing in to a local CLI agent.
- Local agent adapter developer guide ([docs/agent-adapters.md](docs/agent-adapters.md)), GitHub Issue/PR templates, Dependabot config, `CODE_OF_CONDUCT.md`, and Rust/embedded-runtime checks in CI.

## [1.0.4]

- Unified "Current Work" goal overview cards across group and direct chats, added explicit "End Goal", layered shared Bot persona, separate standing preferences, and background memory curation. See [docs/releases/v1.0.4.md](docs/releases/v1.0.4.md).

## [1.0.3]

- Layered Bot persona, preference/fact memory separation, background memory curation, and server module restructure. See [docs/releases/v1.0.3.md](docs/releases/v1.0.3.md).

## [1.0.2]

- Autonomous multi-Bot collaboration improvements, native Auto permission mode, and UI polish. See [docs/releases/v1.0.2.md](docs/releases/v1.0.2.md).

## [1.0.1]

- Improved Bot setup, custom avatars, and embedded local execution packaging. See [docs/releases/v1.0.1.md](docs/releases/v1.0.1.md).

## [1.0.0]

- Initial release with durable Bot goal ownership, multi-Bot chat, native CLI execution, and declarative interactive UI cards. See [docs/releases/v1.0.0.md](docs/releases/v1.0.0.md).
