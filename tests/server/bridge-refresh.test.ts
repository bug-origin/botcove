import { afterEach, beforeEach, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import WebSocket from 'ws';
import type { BridgeCommand } from '@botcove/shared';
import { createApp } from '../../apps/server/src/app';

const token = 'isolated-bridge-refresh-token-1234';
const bridgeToken = 'isolated-bridge-secret-token-1234';
let directory: string;
let instance: Awaited<ReturnType<typeof createApp>>;
let baseUrl: string;
let wsUrl: string;

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'botcove-bridge-refresh-'));
  instance = await createApp({
    databasePath: join(directory, 'db.sqlite'),
    token,
    bridgeToken,
  });
  await instance.app.listen({ host: '127.0.0.1', port: 0 });
  const { port } = instance.app.server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${port}`;
  wsUrl = `ws://127.0.0.1:${port}/bridge`;
});

afterEach(async () => {
  await instance.app.close();
  rmSync(directory, { recursive: true, force: true });
});

const api = (path: string, payload?: unknown) =>
  instance.app.inject({
    method: payload !== undefined ? 'POST' : 'GET',
    url: path,
    headers: { authorization: `Bearer ${token}` },
    payload,
  });

it('refreshes local agent providers live over the bridge and dispatches direct @mentions without a model key', async () => {
  const bridgeId = randomUUID();
  const commands: BridgeCommand[] = [];
  const socket = new WebSocket(wsUrl);
  await new Promise<void>((resolve) => {
    socket.on('open', () => {
      socket.send(
        JSON.stringify({
          type: 'hello',
          token: bridgeToken,
          id: bridgeId,
          name: 'Local Mac',
          providers: [
            { provider: 'codex', version: 'not installed', available: false, reason: '未安装' },
          ],
        }),
      );
    });
    socket.on('message', (raw) => {
      const frame = JSON.parse(raw.toString()) as BridgeCommand;
      commands.push(frame);
      if (frame.type === 'ready') resolve();
    });
  });

  try {
    // Bot created while codex is unavailable starts offline, even with zero API keys configured.
    const bot = (await api('/api/bots', { name: 'CodexPeer', provider: 'codex' })).json();
    expect(instance.store.getBot(bot.id)?.status).toBe('offline');
    const group = (await api('/api/groups', { name: 'DevGroup', botIds: [bot.id] })).json();

    // Trigger live provider refresh without restarting server or bridge.
    const refreshRes = await api('/api/bridges/refresh', {});
    expect(refreshRes.statusCode).toBe(200);
    expect(refreshRes.json()).toEqual({ requested: 1 });
    await expect.poll(() => commands.some((c) => c.type === 'refresh_providers')).toBe(true);

    // Bridge replies with updated provider availability.
    socket.send(
      JSON.stringify({
        type: 'providers_updated',
        providers: [
          { provider: 'codex', version: 'codex 0.50.0', available: true, autoMode: true },
        ],
      }),
    );

    await expect.poll(() => instance.store.getBot(bot.id)?.status).toBe('idle');
    expect(instance.store.getBot(bot.id)?.bridgeId).toBe(bridgeId);

    // Direct @mention in group dispatches straight to the local agent without any conversation LLM configured.
    expect(instance.runtime.hasCoordinator).toBe(false);
    const msgRes = await api('/api/messages', {
      id: randomUUID(),
      groupId: group.id,
      content: '@CodexPeer 检查一下当前仓库状态',
      mentions: [bot.id],
    });
    expect(msgRes.statusCode).toBe(201);
    await expect
      .poll(() => commands.some((c) => c.type === 'run' && c.job.bot.id === bot.id))
      .toBe(true);
    expect(baseUrl).toContain('http://127.0.0.1:');
  } finally {
    socket.close();
  }
});

it('keeps point queries consistent with batch snapshot hydration', async () => {
  const bot = (await api('/api/bots', { name: 'PointBot', provider: 'claude-code' })).json();
  const group = (await api('/api/groups', { name: 'PointGroup', botIds: [bot.id] })).json();
  const messageId = randomUUID();
  await api('/api/messages', {
    id: messageId,
    groupId: group.id,
    content: 'hello snapshot',
    mentions: [],
  });
  const snap = instance.store.snapshot();
  expect(instance.store.getBot(bot.id)).toEqual(snap.bots.find((b) => b.id === bot.id));
  expect(instance.store.getGroup(group.id)).toEqual(snap.groups.find((g) => g.id === group.id));
  expect(instance.store.getMessage(messageId)).toEqual(
    snap.messages.find((m) => m.id === messageId),
  );
  expect(instance.store.listMessages(group.id)).toEqual(
    snap.messages.filter((m) => m.groupId === group.id),
  );
});
