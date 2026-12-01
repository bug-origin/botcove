import { execFile } from 'node:child_process';
import { agentEnvironment } from '../codex.js';

export interface ProbeResult {
  stdout: string;
  ok: boolean;
  code?: string;
  timedOut: boolean;
}

export function probeCommand(
  executable: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  timeoutMs = 10000,
): Promise<ProbeResult> {
  return new Promise((resolve) => {
    execFile(
      executable,
      args,
      {
        encoding: 'utf8',
        timeout: timeoutMs,
        killSignal: 'SIGKILL',
        maxBuffer: 262144,
        env: agentEnvironment(env),
      },
      (error, stdout) =>
        resolve({
          stdout,
          ok: !error,
          code: typeof error?.code === 'string' ? error.code : undefined,
          timedOut: error?.killed === true && error.signal === 'SIGKILL',
        }),
    );
  });
}

export function versionFailureReason(label: string, probe: ProbeResult): string {
  if (probe.code === 'ENOENT') return `本机需安装 ${label}，并完成账号登录`;
  if (probe.timedOut) return `${label} 版本检查超时，请检查本地 CLI 是否能正常启动`;
  if (probe.code === 'EACCES' || probe.code === 'EPERM')
    return `无法执行 ${label}，请检查本地 CLI 路径和文件执行权限`;
  return `${label} 版本检查失败，请检查本地 CLI 路径及安装是否完整`;
}
