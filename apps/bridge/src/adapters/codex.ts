import { agentEnvironment, CodexExecution } from '../codex.js';
import { codexAvailability } from '../codex-availability.js';
import { codexAutoMode } from '../auto-mode.js';
import { probeCommand, versionFailureReason } from './probe.js';
import type { AgentAdapter } from './types.js';

export const codexAdapter: AgentAdapter = {
  id: 'codex',
  label: 'Codex CLI',
  defaultExecutable: 'codex',
  envExecutableKey: 'BOTCOVE_CODEX_PATH',
  async discover(executable, env, options = {}) {
    const version = await probeCommand(executable, ['--version'], env, options.commandTimeoutMs);
    if (!version.ok) {
      return {
        provider: 'codex',
        version: version.code === 'ENOENT' ? 'not installed' : 'unknown',
        available: false,
        reason: versionFailureReason('Codex CLI', version),
      };
    }
    const versionText = version.stdout.trim().slice(0, 80);
    const [availability, autoMode] = await Promise.all([
      codexAvailability(executable, env),
      codexAutoMode(executable, agentEnvironment(env)),
    ]);
    return {
      provider: 'codex',
      version: versionText,
      ...availability,
      autoMode,
      ...(!autoMode
        ? {
            autoModeReason:
              '当前 Codex CLI 不支持或无法验证自动审批，将逐次确认；可更新 CLI 后重启',
          }
        : {}),
    };
  },
  createExecution(executable, job, callbacks, options) {
    return new CodexExecution(executable, job, callbacks, options);
  },
};
