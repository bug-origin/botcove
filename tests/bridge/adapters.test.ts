import { expect, it, vi } from 'vitest';
import type { AgentJob } from '@botcove/shared';
import {
  AgentAdapterRegistry,
  defaultAdapterRegistry,
  type AgentAdapter,
} from '../../apps/bridge/src/providers';

it('registers built-in Codex and Claude Code adapters by default', () => {
  expect(defaultAdapterRegistry.list().map((a) => a.id)).toEqual(['codex', 'claude-code']);
  expect(defaultAdapterRegistry.get('codex')?.envExecutableKey).toBe('BOTCOVE_CODEX_PATH');
  expect(defaultAdapterRegistry.get('claude-code')?.envExecutableKey).toBe('BOTCOVE_CLAUDE_PATH');
});

it('supports custom adapter registration, discovery, and execution instantiation', async () => {
  const run = vi.fn(async () => ({ status: 'completed' as const, text: 'done' }));
  const cancel = vi.fn(async () => {});
  const custom: AgentAdapter = {
    id: 'codex',
    label: 'Custom Local CLI',
    defaultExecutable: 'custom-cli',
    envExecutableKey: 'CUSTOM_CLI_PATH',
    async discover(executable) {
      return { provider: 'codex', version: `mock:${executable}`, available: true, autoMode: true };
    },
    createExecution() {
      return { run, cancel };
    },
  };
  const registry = new AgentAdapterRegistry([custom]);
  const discovered = await registry.discoverAll({ CUSTOM_CLI_PATH: '/opt/bin/custom-cli' });
  expect(discovered.executables.codex).toBe('/opt/bin/custom-cli');
  expect(discovered.providers).toEqual([
    { provider: 'codex', version: 'mock:/opt/bin/custom-cli', available: true, autoMode: true },
  ]);
  const execution = registry.createExecution(
    'codex',
    discovered.executables.codex,
    {} as AgentJob,
    { session: () => {}, progress: () => {}, approval: () => {} },
  );
  expect(await execution.run()).toEqual({ status: 'completed', text: 'done' });
  expect(run).toHaveBeenCalledTimes(1);
});
