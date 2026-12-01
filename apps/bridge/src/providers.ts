import { defaultAdapterRegistry } from './adapters/registry.js';
import type { AdapterDiscoveryOptions } from './adapters/types.js';

export type {
  AdapterDiscoveryOptions,
  AdapterExecutionOptions,
  AgentAdapter,
  ProviderStatus,
} from './adapters/types.js';
export { AgentAdapterRegistry, defaultAdapterRegistry } from './adapters/registry.js';

export function discoverProviders(
  env: NodeJS.ProcessEnv = process.env,
  options: AdapterDiscoveryOptions = {},
) {
  return defaultAdapterRegistry.discoverAll(env, options);
}
