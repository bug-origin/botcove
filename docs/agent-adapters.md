# 本地 Agent 适配器开发指南

Botcove 的核心定位是**在本地把各类 AI Agent 拉进群里协同干活**。Bridge 层通过可插拔的 `AgentAdapterRegistry` 统一管理所有本地执行工具的探测、启动、进度回传、原生权限交互和中断恢复。

## 核心结构

| 文件                                                            | 职责                                                  |
| --------------------------------------------------------------- | ----------------------------------------------------- |
| [types.ts](../apps/bridge/src/adapters/types.ts)                | `AgentAdapter` 接口定义（发现 + 创建执行实例）        |
| [probe.ts](../apps/bridge/src/adapters/probe.ts)                | 通用 CLI 探测辅助函数与错误信息规范                   |
| [registry.ts](../apps/bridge/src/adapters/registry.ts)          | `AgentAdapterRegistry` 与默认内置注册表               |
| [codex.ts](../apps/bridge/src/adapters/codex.ts)                | 内置 Codex CLI 适配器                                 |
| [claude-code.ts](../apps/bridge/src/adapters/claude-code.ts)    | 内置 Claude Code 适配器                               |
| [packages/shared/src/index.ts](../packages/shared/src/index.ts) | `Provider` 联合类型与前端展示元数据 `providerCatalog` |

## 如何接入一个新的本地 CLI Agent（例如 Gemini CLI / OpenCode / Aider）

### 1. 在共享层声明 Provider 元数据

1. 在 [packages/shared/src/index.ts](../packages/shared/src/index.ts) 的 `Provider` 类型、`providerCatalog` 与 `providerLabel` 中添加新适配器条目（含图标路径与显示名）。
2. 在 [packages/shared/src/schemas.ts](../packages/shared/src/schemas.ts) 的 `botSchema` 与 [apps/server/src/app.ts](../apps/server/src/app.ts) 的 `providerListSchema` 中加入对应枚举值。

### 2. 实现 `AgentExecution`

参照 [execution.ts](../apps/bridge/src/execution.ts)，为目标 CLI 编写执行类并实现：

- `run(): Promise<AgentResult>`：启动本机 CLI 子进程、通过 `callbacks.progress` / `callbacks.activity` / `callbacks.session` 上报状态，并在退出时返回明确终态（`completed` / `failed` / `cancelled`）。
- `cancel(): Promise<void>`：优雅终止（先 `SIGINT`/`SIGTERM`，超时后再强制结束进程组）并等待真实进程退出。
- 可选 `approve()` / `respond()`：若 CLI 支持原生工具审批或提问，将请求转发为 `NativeRequestSpec` 卡片，并在收到用户回复后写回同一子进程。

安全约定：

- 启动子进程前务必通过 `agentEnvironment()` 过滤 `BRAIN_*`、`BOTCOVE_*` 等平台密钥变量；
- 绝不回传隐藏推理（thinking）或凭据内容到群聊；
- 只读任务（`job.resourceMode === 'read'`）不得放行写入或提权操作。

### 3. 实现 `AgentAdapter` 并注册

在 `apps/bridge/src/adapters/<your-agent>.ts` 实现 `AgentAdapter`：

```ts
import type { AgentAdapter } from './types.js';
import { probeCommand, versionFailureReason } from './probe.js';

export const myAgentAdapter: AgentAdapter = {
  id: 'my-agent',
  label: 'My Local Agent',
  defaultExecutable: 'my-agent',
  envExecutableKey: 'BOTCOVE_MY_AGENT_PATH',
  async discover(executable, env, options) {
    const version = await probeCommand(executable, ['--version'], env, options?.commandTimeoutMs);
    if (!version.ok) {
      return {
        provider: 'my-agent',
        version: version.code === 'ENOENT' ? 'not installed' : 'unknown',
        available: false,
        reason: versionFailureReason('My Local Agent', version),
      };
    }
    return {
      provider: 'my-agent',
      version: version.stdout.trim().slice(0, 80),
      available: true,
      autoMode: false,
    };
  },
  createExecution(executable, job, callbacks, options) {
    return new MyAgentExecution(executable, job, callbacks, options);
  },
};
```

随后在 [registry.ts](../apps/bridge/src/adapters/registry.ts) 的 `defaultAdapterRegistry` 中注册即可生效。

### 4. 补充隔离测试

不要在自动化测试中依赖真实登录账号或外网调用。参考 [tests/bridge/adapters.test.ts](../tests/bridge/adapters.test.ts) 与 [tests/bridge/providers.test.ts](../tests/bridge/providers.test.ts)，用本地 mock 脚本验证版本探测、登录检查、取消终止、错误兜底和原生权限流程，再运行：

```sh
npm run typecheck
npm test
npm run release:check
```
