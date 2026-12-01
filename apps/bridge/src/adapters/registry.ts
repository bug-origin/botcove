import type { AgentJob, BridgeInfo, Provider } from '@botcove/shared';
import type { AgentCallbacks, AgentExecution } from '../execution.js';
import { codexAdapter } from './codex.js';
import { claudeCodeAdapter } from './claude-code.js';
import type { AdapterDiscoveryOptions, AdapterExecutionOptions, AgentAdapter } from './types.js';

export class AgentAdapterRegistry {
  private adapters = new Map<Provider, AgentAdapter>();

  constructor(initial: AgentAdapter[] = []) {
    for (const adapter of initial) this.register(adapter);
  }

  register(adapter: AgentAdapter): this {
    this.adapters.set(adapter.id, adapter);
    return this;
  }

  get(id: Provider): AgentAdapter | undefined {
    return this.adapters.get(id);
  }

  list(): AgentAdapter[] {
    return [...this.adapters.values()];
  }

  resolveExecutable(adapter: AgentAdapter, env: NodeJS.ProcessEnv = process.env): string {
    return env[adapter.envExecutableKey] ?? adapter.defaultExecutable;
  }

  async discoverAll(
    env: NodeJS.ProcessEnv = process.env,
    options: AdapterDiscoveryOptions = {},
  ): Promise<{ executables: Record<Provider, string>; providers: BridgeInfo['providers'] }> {
    const entries = this.list();
    const executables = {} as Record<Provider, string>;
    for (const adapter of entries) {
      executables[adapter.id] = this.resolveExecutable(adapter, env);
    }
    // Never block the event loop while another adapter is answering its handshake.
    const providers = await Promise.all(
      entries.map((adapter) => adapter.discover(executables[adapter.id], env, options)),
    );
    return { executables, providers };
  }

  createExecution(
    provider: Provider,
    executable: string,
    job: AgentJob,
    callbacks: AgentCallbacks,
    options?: AdapterExecutionOptions,
  ): AgentExecution {
    const adapter = this.get(provider);
    if (!adapter) throw new Error(`未注册本地执行适配器：${provider}`);
    return adapter.createExecution(executable, job, callbacks, options);
  }
}

export const defaultAdapterRegistry = new AgentAdapterRegistry([codexAdapter, claudeCodeAdapter]);
