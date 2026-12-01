import { ClaudeExecution } from '../claude.js';
import { probeCommand, versionFailureReason } from './probe.js';
import type { AgentAdapter } from './types.js';

const requiredFlags = [
  '--restricted',
  '--safe-mode',
  '--permission-prompts',
  '--system-prompt-snapshot',
  '--replay-user-messages',
] as const;

export const claudeCodeAdapter: AgentAdapter = {
  id: 'claude-code',
  label: 'Claude Code',
  defaultExecutable: 'claude',
  envExecutableKey: 'BOTCOVE_CLAUDE_PATH',
  async discover(executable, env, options = {}) {
    const version = await probeCommand(executable, ['--version'], env, options.commandTimeoutMs);
    if (!version.ok) {
      return {
        provider: 'claude-code',
        version: version.code === 'ENOENT' ? 'not installed' : 'unknown',
        available: false,
        reason: versionFailureReason('Claude Code', version),
      };
    }
    const versionText = version.stdout.trim().slice(0, 80);
    const auth = await probeCommand(executable, ['auth', 'status'], env, options.commandTimeoutMs);
    if (auth.timedOut) {
      return {
        provider: 'claude-code',
        version: versionText,
        available: false,
        reason: 'Claude Code 账号状态检查超时，请检查本地 CLI 是否能正常启动',
      };
    }
    let authenticated = auth.ok;
    try {
      authenticated = authenticated && JSON.parse(auth.stdout).loggedIn === true;
    } catch {
      authenticated = false;
    }
    const help = await probeCommand(executable, ['--help'], env, options.commandTimeoutMs);
    if (help.timedOut) {
      return {
        provider: 'claude-code',
        version: versionText,
        available: false,
        reason: 'Claude Code 接口检查超时，请检查本地 CLI 是否能正常启动',
      };
    }
    if (!help.ok || !requiredFlags.every((flag) => help.stdout.includes(flag))) {
      return {
        provider: 'claude-code',
        version: versionText,
        available: false,
        reason: '请更新 Claude Code，当前版本不支持所需的受限执行接口',
      };
    }
    const autoMode = /--permission-mode\b[\s\S]*?["']auto["']/.test(help.stdout);
    return {
      provider: 'claude-code',
      version: versionText,
      available: authenticated,
      autoMode,
      ...(!autoMode
        ? {
            autoModeReason: '当前 Claude Code 未报告 Auto 模式支持，将逐次确认；可更新 CLI 后重启',
          }
        : {}),
      ...(!authenticated ? { reason: 'Claude Code 尚未完成本机账号登录' } : {}),
    };
  },
  createExecution(executable, job, callbacks, options) {
    return new ClaudeExecution(executable, job, callbacks, options);
  },
};
