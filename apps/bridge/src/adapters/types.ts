import type { AgentJob, BridgeInfo, Provider } from '@botcove/shared';
import type { AgentCallbacks, AgentExecution } from '../execution.js';

export type ProviderStatus = BridgeInfo['providers'][number];

export interface AdapterDiscoveryOptions {
  commandTimeoutMs?: number;
}

export interface AdapterExecutionOptions {
  timeoutMs?: number;
  autoModeSupported?: boolean;
}

/**
 * Pluggable local CLI agent adapter contract.
 * Implement this interface and register it in `apps/bridge/src/adapters/registry.ts`
 * to bring any local coding or CLI agent into Botcove group chats.
 */
export interface AgentAdapter {
  readonly id: Provider;
  readonly label: string;
  readonly defaultExecutable: string;
  readonly envExecutableKey: string;
  discover(
    executable: string,
    env: NodeJS.ProcessEnv,
    options?: AdapterDiscoveryOptions,
  ): Promise<ProviderStatus>;
  createExecution(
    executable: string,
    job: AgentJob,
    callbacks: AgentCallbacks,
    options?: AdapterExecutionOptions,
  ): AgentExecution;
}
