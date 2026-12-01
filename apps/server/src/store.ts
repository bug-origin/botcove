import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import type { Bot, Group, Message, Snapshot, Task, TaskExecution } from '@botcove/shared';
import { goalSelect, artifactSelect } from './work/work-records.js';
import type { WorkGoal, WorkArtifact } from '@botcove/shared';
export function createStore(path: string) {
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  for (const file of [
    '001_initial.sql',
    '002_runtime.sql',
    '003_dialogue.sql',
    '004_session_delivery.sql',
    '005_ui_documents.sql',
    '006_native_requests.sql',
    '007_device_bindings.sql',
    '008_direct_chats.sql',
    '009_remove_workspace.sql',
    '010_bot_coordinators.sql',
    '011_empty_start.sql',
    '012_bot_attention.sql',
    '013_task_pipelines.sql',
    '014_durable_work.sql',
    '015_work_ownership.sql',
    '016_bot_avatars.sql',
    '017_message_attention_order.sql',
    '018_bot_context.sql',
    '019_memory_curation.sql',
  ]) {
    const hasHistory = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='schema_migrations'")
      .get();
    const version = Number(file.slice(0, 3));
    if (hasHistory && db.prepare('SELECT 1 FROM schema_migrations WHERE version=?').get(version))
      continue;
    db.transaction(() =>
      db.exec(
        readFileSync(
          process.env.BOTCOVE_MIGRATIONS_DIR
            ? resolve(process.env.BOTCOVE_MIGRATIONS_DIR, file)
            : new URL('../migrations/' + file, import.meta.url),
          'utf8',
        ),
      ),
    )();
  }
  // Presence is ephemeral. Restarting a server must never leave a bot falsely online.
  db.prepare("UPDATE bots SET status='offline'").run();
  db.prepare(
    "UPDATE tasks SET status='failed', error='服务重启，执行连接已中断', finished_at=? WHERE status IN ('running','cancelling')",
  ).run(new Date().toISOString());
  db.prepare("UPDATE task_approvals SET status='cancelled' WHERE status='pending'").run();
  db.prepare("UPDATE native_requests SET status='cancelled' WHERE status='pending'").run();
  db.prepare("UPDATE dialogue_inbox SET status='queued' WHERE status='processing'").run();
  db.prepare(
    "UPDATE worker_runs SET status='unknown',error='服务重启，执行结果尚未核实',finished_at=? WHERE status IN ('running','cancelling')",
  ).run(new Date().toISOString());
  db.prepare("UPDATE task_changes SET status='interrupted' WHERE status='pending'").run();
  db.prepare(
    "UPDATE task_changes SET status='interrupted' WHERE status='ready' AND task_id IN (SELECT id FROM tasks WHERE status='failed')",
  ).run();
  db.prepare(
    "UPDATE routing_decisions SET status='failed',reason='服务重启，未重放历史路由请求' WHERE status='pending'",
  ).run();
  let revision = 0;
  const all = <T>(sql: string, ...params: unknown[]) => db.prepare(sql).all(...params) as T[];
  const get = <T>(sql: string, ...params: unknown[]) =>
    db.prepare(sql).get(...params) as T | undefined;
  const groupBy = <T, K>(items: T[], key: (item: T) => K) => {
    const map = new Map<K, T[]>();
    for (const item of items) {
      const k = key(item);
      const list = map.get(k);
      if (list) list.push(item);
      else map.set(k, [item]);
    }
    return map;
  };
  type SpecRow = Omit<TaskExecution, 'changes' | 'pendingChange'> & { taskId: string };
  type ChangeRow = {
    taskId: string;
    version: number;
    instruction: string;
    createdAt: string;
    status: string;
  };
  type WorkerRow = Pick<TaskExecution, 'provider' | 'parentTaskId' | 'review'> & { taskId: string };
  type PipelineRow = { taskId: string; id: string; title: string };
  type HealthRow = NonNullable<TaskExecution['health']> & { taskId: string };
  type ContractRow = {
    task_id: string;
    criteria: string;
    next_action: string;
    wait_condition: string | null;
    next_wake_at: string | null;
    deadline: string | null;
    max_runs: number;
    state: string;
  };
  type WorkspaceRow = NonNullable<TaskExecution['workspace']> & { taskId: string };
  type NativeRow = {
    id: string;
    task_id: string;
    message_id: string;
    spec: string;
    status: 'pending' | 'answered' | 'cancelled';
    response: string | null;
  };
  type CardRow = {
    message_id: string;
    document: string;
    status: NonNullable<Message['ui']>['status'];
    response: string | null;
  };
  function buildExecution(
    spec: SpecRow | undefined,
    pending: TaskExecution['pendingChange'] | undefined,
    worker: WorkerRow | undefined,
    pipeline: TaskExecution['pipeline'] | undefined,
    health: TaskExecution['health'] | undefined,
    contract: ContractRow | undefined,
    workspace: TaskExecution['workspace'] | undefined,
    changes: TaskExecution['changes'],
  ): TaskExecution | undefined {
    if (!spec) return;
    const { taskId: _specTaskId, ...specData } = spec;
    const workerData = worker
      ? { provider: worker.provider, parentTaskId: worker.parentTaskId, review: worker.review }
      : undefined;
    return {
      ...specData,
      ...workerData,
      pipeline,
      health,
      ...(workspace ? { workspace } : {}),
      ...(contract
        ? {
            contract: {
              criteria: JSON.parse(contract.criteria),
              nextAction: contract.next_action,
              waitCondition: contract.wait_condition,
              nextWakeAt: contract.next_wake_at,
              deadline: contract.deadline,
              maxRuns: contract.max_runs,
              state: contract.state,
            },
          }
        : {}),
      pendingChange: pending ?? null,
      changes,
    };
  }
  function execution(taskId: string): TaskExecution | undefined {
    const spec = get<SpecRow>(
      'SELECT task_id AS taskId, version,executed_version AS executedVersion,goal,context_message_id AS contextMessageId,activity,report,updated_at AS updatedAt FROM task_specs WHERE task_id=?',
      taskId,
    );
    if (!spec) return;
    const pending = get<TaskExecution['pendingChange']>(
      "SELECT instruction,status FROM task_changes WHERE task_id=? AND status IN ('pending','interrupted') ORDER BY version DESC LIMIT 1",
      taskId,
    );
    const worker = get<WorkerRow>(
      'SELECT task_id AS taskId, provider,parent_task_id AS parentTaskId,review FROM task_workers WHERE task_id=?',
      taskId,
    );
    const pipeline = get<TaskExecution['pipeline']>(
      'SELECT p.id,p.title FROM task_pipeline_bindings b JOIN task_pipelines p ON p.id=b.pipeline_id WHERE b.task_id=?',
      taskId,
    );
    const health = get<TaskExecution['health']>(
      'SELECT state,detail,last_activity_at AS lastActivityAt,last_heartbeat_at AS lastHeartbeatAt,observed_at AS observedAt FROM task_health WHERE task_id=?',
      taskId,
    );
    const contract = get<ContractRow>('SELECT * FROM task_contracts WHERE task_id=?', taskId);
    const workspace = get<TaskExecution['workspace']>(
      'SELECT w.root,w.path,w.base_commit AS baseCommit,w.review FROM pipeline_workspaces w JOIN task_pipeline_bindings b ON b.pipeline_id=w.pipeline_id WHERE b.task_id=?',
      taskId,
    );
    const changes = all<TaskExecution['changes'][number]>(
      "SELECT version,instruction,created_at AS createdAt FROM task_changes WHERE task_id=? AND status IN ('ready','accepted') ORDER BY version",
      taskId,
    );
    return buildExecution(spec, pending, worker, pipeline, health, contract, workspace, changes);
  }
  function hydrateBot(
    row: Bot & { avatarType: 'emoji' | 'image' | null; avatarValue: string | null },
  ): Bot {
    const { avatarType, avatarValue, ...bot } = row;
    return {
      ...bot,
      avatar: avatarType && avatarValue ? { type: avatarType, value: avatarValue } : null,
    };
  }
  function hydrateMessage(
    m: Omit<Message, 'mentions'> & { mentions: string },
    native: NativeRow | undefined,
    card: CardRow | undefined,
  ): Message {
    return {
      ...m,
      ...(native
        ? {
            nativeRequest: {
              ...JSON.parse(native.spec),
              id: native.id,
              taskId: native.task_id,
              status: native.status,
              response: native.response ? JSON.parse(native.response) : null,
            },
          }
        : {}),
      mentions: JSON.parse(m.mentions),
      ...(card
        ? {
            ui: {
              document: JSON.parse(card.document),
              status: card.status,
              response: card.response,
            },
          }
        : {}),
    };
  }
  function getBot(id: string): Bot | undefined {
    const row = get<Bot & { avatarType: 'emoji' | 'image' | null; avatarValue: string | null }>(
      'SELECT b.id, b.owner_id AS ownerId, b.name, b.description, b.provider, b.status, b.bridge_id AS bridgeId, b.created_at AS createdAt, a.type AS avatarType, a.value AS avatarValue FROM bots b LEFT JOIN bot_avatars a ON a.bot_id=b.id WHERE b.id=?',
      id,
    );
    return row ? hydrateBot(row) : undefined;
  }
  function listBots(): Bot[] {
    return all<Bot & { avatarType: 'emoji' | 'image' | null; avatarValue: string | null }>(
      'SELECT b.id, b.owner_id AS ownerId, b.name, b.description, b.provider, b.status, b.bridge_id AS bridgeId, b.created_at AS createdAt, a.type AS avatarType, a.value AS avatarValue FROM bots b LEFT JOIN bot_avatars a ON a.bot_id=b.id ORDER BY b.created_at',
    ).map(hydrateBot);
  }
  function getGroup(id: string): Group | undefined {
    const row = get<Omit<Group, 'botIds' | 'directBotId'> & { directBotId: string | null }>(
      'SELECT g.id, g.name, g.description, g.created_at AS createdAt, d.bot_id AS directBotId FROM groups g LEFT JOIN direct_chats d ON d.group_id=g.id WHERE g.id=?',
      id,
    );
    if (!row) return;
    const { directBotId, ...g } = row;
    return {
      ...g,
      ...(directBotId ? { directBotId } : {}),
      botIds: all<{ botId: string }>(
        'SELECT bot_id AS botId FROM group_bots WHERE group_id=? ORDER BY rowid',
        id,
      ).map((x) => x.botId),
    };
  }
  function listGroups(): Group[] {
    const members = groupBy(
      all<{ groupId: string; botId: string }>(
        'SELECT group_id AS groupId, bot_id AS botId FROM group_bots ORDER BY rowid',
      ),
      (r) => r.groupId,
    );
    return all<Omit<Group, 'botIds' | 'directBotId'> & { directBotId: string | null }>(
      'SELECT g.id, g.name, g.description, g.created_at AS createdAt, d.bot_id AS directBotId FROM groups g LEFT JOIN direct_chats d ON d.group_id=g.id ORDER BY g.created_at',
    ).map(({ directBotId, ...g }) => ({
      ...g,
      ...(directBotId ? { directBotId } : {}),
      botIds: (members.get(g.id) ?? []).map((x) => x.botId),
    }));
  }
  function getTask(id: string): Task | undefined {
    const task = get<Task>(
      'SELECT t.id,t.goal_id AS goalId, COALESCE(r.group_id,t.group_id) AS groupId, t.group_id AS originGroupId, bot_id AS botId, input, status, created_at AS createdAt, started_at AS startedAt, finished_at AS finishedAt, result, error, correlation_id AS correlationId, round FROM tasks t LEFT JOIN task_routes r ON r.task_id=t.id WHERE t.id=?',
      id,
    );
    return task ? { ...task, execution: execution(task.id) } : undefined;
  }
  function attachExecutions(tasks: Task[]): Task[] {
    if (!tasks.length) return [];
    const specs = new Map(
      all<SpecRow>(
        'SELECT task_id AS taskId, version,executed_version AS executedVersion,goal,context_message_id AS contextMessageId,activity,report,updated_at AS updatedAt FROM task_specs',
      ).map((r) => [r.taskId, r]),
    );
    if (!specs.size) return tasks.map((t) => ({ ...t, execution: undefined }));
    const workers = new Map(
      all<WorkerRow>(
        'SELECT task_id AS taskId, provider,parent_task_id AS parentTaskId,review FROM task_workers',
      ).map((r) => [r.taskId, r]),
    );
    const pipelines = new Map(
      all<PipelineRow>(
        'SELECT b.task_id AS taskId, p.id, p.title FROM task_pipeline_bindings b JOIN task_pipelines p ON p.id=b.pipeline_id',
      ).map(({ taskId, id, title }) => [taskId, { id, title }]),
    );
    const healths = new Map(
      all<HealthRow>(
        'SELECT task_id AS taskId, state,detail,last_activity_at AS lastActivityAt,last_heartbeat_at AS lastHeartbeatAt,observed_at AS observedAt FROM task_health',
      ).map(({ taskId, ...h }) => [taskId, h]),
    );
    const contracts = new Map(
      all<ContractRow>('SELECT * FROM task_contracts').map((r) => [r.task_id, r]),
    );
    const workspaces = new Map(
      all<WorkspaceRow>(
        'SELECT b.task_id AS taskId, w.root,w.path,w.base_commit AS baseCommit,w.review FROM pipeline_workspaces w JOIN task_pipeline_bindings b ON b.pipeline_id=w.pipeline_id',
      ).map(({ taskId, ...w }) => [taskId, w]),
    );
    const allChanges = all<ChangeRow>(
      'SELECT task_id AS taskId, version, instruction, created_at AS createdAt, status FROM task_changes ORDER BY version',
    );
    const pendingByTask = new Map<string, TaskExecution['pendingChange']>();
    const acceptedByTask = new Map<string, TaskExecution['changes']>();
    for (const c of allChanges) {
      if (c.status === 'pending' || c.status === 'interrupted') {
        pendingByTask.set(c.taskId, {
          instruction: c.instruction,
          status: c.status as 'pending' | 'interrupted',
        });
      } else if (c.status === 'ready' || c.status === 'accepted') {
        const list = acceptedByTask.get(c.taskId);
        const item = { version: c.version, instruction: c.instruction, createdAt: c.createdAt };
        if (list) list.push(item);
        else acceptedByTask.set(c.taskId, [item]);
      }
    }
    return tasks.map((t) => ({
      ...t,
      execution: buildExecution(
        specs.get(t.id),
        pendingByTask.get(t.id),
        workers.get(t.id),
        pipelines.get(t.id),
        healths.get(t.id),
        contracts.get(t.id),
        workspaces.get(t.id),
        acceptedByTask.get(t.id) ?? [],
      ),
    }));
  }
  function listTasks(filter?: {
    statuses?: Task['status'][];
    botId?: string;
    goalId?: string;
    correlationId?: string;
  }): Task[] {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (filter?.statuses?.length) {
      clauses.push(`t.status IN (${filter.statuses.map(() => '?').join(',')})`);
      params.push(...filter.statuses);
    }
    if (filter?.botId) {
      clauses.push('t.bot_id=?');
      params.push(filter.botId);
    }
    if (filter?.goalId) {
      clauses.push('t.goal_id=?');
      params.push(filter.goalId);
    }
    if (filter?.correlationId) {
      clauses.push('t.correlation_id=?');
      params.push(filter.correlationId);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = all<Task>(
      `SELECT t.id,t.goal_id AS goalId, COALESCE(r.group_id,t.group_id) AS groupId, t.group_id AS originGroupId, bot_id AS botId, input, status, created_at AS createdAt, started_at AS startedAt, finished_at AS finishedAt, result, error, correlation_id AS correlationId, round FROM tasks t LEFT JOIN task_routes r ON r.task_id=t.id ${where} ORDER BY created_at`,
      ...params,
    );
    return attachExecutions(rows);
  }
  function getMessage(id: string): Message | undefined {
    const m = get<Omit<Message, 'mentions'> & { mentions: string }>(
      'SELECT id, group_id AS groupId, sender_id AS senderId, sender_type AS senderType, content, mentions, reply_to AS replyTo, timestamp, message_type AS messageType, correlation_id AS correlationId FROM messages WHERE id=?',
      id,
    );
    if (!m) return;
    const native = get<NativeRow>(
      'SELECT id,task_id,message_id,spec,status,response FROM native_requests WHERE message_id=?',
      m.id,
    );
    const card = get<CardRow>(
      'SELECT message_id,document,status,response FROM ui_documents WHERE message_id=?',
      m.id,
    );
    return hydrateMessage(m, native, card);
  }
  function listMessages(groupId?: string): Message[] {
    const rows = groupId
      ? all<Omit<Message, 'mentions'> & { mentions: string }>(
          'SELECT id, group_id AS groupId, sender_id AS senderId, sender_type AS senderType, content, mentions, reply_to AS replyTo, timestamp, message_type AS messageType, correlation_id AS correlationId FROM messages WHERE group_id=? ORDER BY timestamp, rowid',
          groupId,
        )
      : all<Omit<Message, 'mentions'> & { mentions: string }>(
          'SELECT id, group_id AS groupId, sender_id AS senderId, sender_type AS senderType, content, mentions, reply_to AS replyTo, timestamp, message_type AS messageType, correlation_id AS correlationId FROM messages ORDER BY timestamp, rowid',
        );
    if (!rows.length) return [];
    const natives = new Map(
      (groupId
        ? all<NativeRow>(
            'SELECT n.id,n.task_id,n.message_id,n.spec,n.status,n.response FROM native_requests n JOIN messages m ON m.id=n.message_id WHERE m.group_id=?',
            groupId,
          )
        : all<NativeRow>('SELECT id,task_id,message_id,spec,status,response FROM native_requests')
      ).map((r) => [r.message_id, r]),
    );
    const cards = new Map(
      (groupId
        ? all<CardRow>(
            'SELECT u.message_id,u.document,u.status,u.response FROM ui_documents u JOIN messages m ON m.id=u.message_id WHERE m.group_id=?',
            groupId,
          )
        : all<CardRow>('SELECT message_id,document,status,response FROM ui_documents')
      ).map((r) => [r.message_id, r]),
    );
    return rows.map((m) => hydrateMessage(m, natives.get(m.id), cards.get(m.id)));
  }
  function snapshot(): Snapshot {
    const projectGroups = groupBy(
      all<{ projectId: string; groupId: string }>(
        'SELECT project_id AS projectId, group_id AS groupId FROM project_groups',
      ),
      (r) => r.projectId,
    );
    return {
      groups: listGroups(),
      bots: listBots(),
      messages: listMessages(),
      tasks: listTasks(),
      goals: all<Omit<WorkGoal, 'criteria'> & { criteria: string }>(
        `${goalSelect} ORDER BY created_at`,
      ).map((g) => ({ ...g, criteria: JSON.parse(g.criteria) })),
      artifacts: all<WorkArtifact>(`${artifactSelect} ORDER BY created_at`),
      projects: all<{ id: string; name: string }>('SELECT id,name FROM work_projects').map((p) => ({
        ...p,
        groupIds: (projectGroups.get(p.id) ?? []).map((g) => g.groupId),
      })),
      conversations: all(
        "SELECT DISTINCT bot_id AS botId,group_id AS groupId,status FROM dialogue_inbox WHERE status IN ('queued','processing')",
      ),
      dialogueFailures: all(
        "SELECT i.bot_id AS botId,i.group_id AS groupId,i.source_message_id AS messageId,COALESCE(t.error,a.error,'回复模型暂不可用，请检查模型设置') AS error,CASE WHEN t.id IS NULL AND a.status='failed' THEN 'attention' ELSE 'dialogue' END AS stage FROM dialogue_inbox i JOIN group_bots g ON g.group_id=i.group_id AND g.bot_id=i.bot_id JOIN messages m ON m.id=i.source_message_id LEFT JOIN coordinator_turns t ON t.inbox_id=i.id LEFT JOIN attention_decisions a ON a.inbox_id=i.id WHERE i.status='failed' AND i.kind='message' AND m.sender_type IN ('human','bot')",
      ),
      approvals: all<Omit<import('@botcove/shared').Approval, 'detail'> & { detail: string }>(
        'SELECT id,task_id AS taskId,kind,detail,status,created_at AS createdAt FROM task_approvals ORDER BY created_at',
      ).map((a) => ({ ...a, detail: JSON.parse(a.detail) })),
      user: { id: 'user_local', name: '我' },
      revision,
    };
  }
  function insertMessage(m: Message) {
    db.prepare('INSERT INTO messages VALUES(?,?,?,?,?,?,?,?,?,?)').run(
      m.id,
      m.groupId,
      m.senderId,
      m.senderType,
      m.content,
      JSON.stringify(m.mentions),
      m.replyTo,
      m.timestamp,
      m.messageType,
      m.correlationId,
    );
  }
  return {
    db,
    snapshot,
    getBot,
    listBots,
    getGroup,
    listGroups,
    getTask,
    listTasks,
    getMessage,
    listMessages,
    insertMessage,
    changed: () => ++revision,
    id: randomUUID,
  };
}
export type Store = ReturnType<typeof createStore>;
