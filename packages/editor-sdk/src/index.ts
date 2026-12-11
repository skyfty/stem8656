export type EditorKind = 'cpp' | 'python' | 'scratch';
export type EditorMode = 'EXAM' | 'PERSONAL' | 'PRACTICE' | 'TEMPLATE';

export * from './project-files';

export interface EditorProject {
  canEdit?: boolean;
  content: Record<string, unknown>;
  id: string;
  kind: EditorKind;
  name: string;
  revision: number;
  updatedAt: string;
}

export interface EditorSessionResult {
  accessToken: string;
  attemptId?: string;
  canEdit: boolean;
  expiresAt: string;
  kind: EditorKind;
  mode: EditorMode;
  practiceAttemptId?: string;
  practiceQuestionId?: string;
  projectAction: 'edit' | 'run';
  projectId?: string;
}

const TOKEN_KEY = 'stem86_editor_token';
const CONTEXT_KEY = 'stem86_editor_context';
const DB_NAME = 'stem86-editor-local';
const STORE_NAME = 'projects';

function openDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function localRequest<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const request = action(tx.objectStore(STORE_NAME));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => db.close();
  });
}

export function ticketFromUrl() {
  return new URLSearchParams(location.search).get('ticket');
}

export function setEditorToken(token: null | string) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

export function getEditorToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function getEditorContext(): null | {
  attemptId?: string;
  canEdit?: boolean;
  mode?: EditorMode;
  practiceAttemptId?: string;
  practiceQuestionId?: string;
  projectAction?: 'edit' | 'run';
  projectId?: string;
} {
  const raw = sessionStorage.getItem(CONTEXT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function api<T>(path: string, init: RequestInit = {}) {
  const token = getEditorToken();
  const response = await fetch(`/api/v1${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.code) {
    throw new Error(body.error ?? body.message ?? `HTTP ${response.status}`);
  }
  return body.data as T;
}

export async function exchangeTicket() {
  const ticket = ticketFromUrl();
  if (!ticket) return null;
  const session = await api<EditorSessionResult>('/editor-sessions/exchange', {
    body: JSON.stringify({ ticket }),
    method: 'POST',
  });
  setEditorToken(session.accessToken);
  sessionStorage.setItem(
    CONTEXT_KEY,
    JSON.stringify({
      attemptId: session.attemptId,
      canEdit: session.canEdit,
      mode: session.mode,
      practiceAttemptId: session.practiceAttemptId,
      practiceQuestionId: session.practiceQuestionId,
      projectAction: session.projectAction,
      projectId: session.projectId,
    }),
  );
  const next = new URL(location.href);
  next.searchParams.delete('ticket');
  history.replaceState({}, '', next);
  return session;
}

export async function listAccountProjects(kind: EditorKind) {
  if (!getEditorToken()) return [];
  return api<EditorProject[]>(`/projects?kind=${kind}`);
}

export async function getAccountProject(id: string) {
  if (!getEditorToken()) return null;
  return api<EditorProject>(`/projects/${id}`);
}

export async function deleteAccountProject(id: string) {
  if (!getEditorToken()) throw new Error('账号未登录');
  return api<{ deleted: boolean }>(`/projects/${id}`, { method: 'DELETE' });
}

export async function listLocalProjects(kind: EditorKind) {
  const rows = await localRequest<EditorProject[]>(
    'readonly',
    (store) => store.getAll() as IDBRequest<EditorProject[]>,
  );
  return rows
    .filter((item) => item.kind === kind)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveLocalProject(input: {
  content: Record<string, unknown>;
  id?: string;
  kind: EditorKind;
  name: string;
  revision?: number;
}) {
  const project: EditorProject = {
    content: input.content,
    id: input.id ?? crypto.randomUUID(),
    kind: input.kind,
    name: input.name,
    revision: (input.revision ?? 0) + 1,
    updatedAt: new Date().toISOString(),
  };
  await localRequest(
    'readwrite',
    (store) => store.put(project) as IDBRequest<IDBValidKey>,
  );
  return project;
}

export async function deleteLocalProject(id: string) {
  await localRequest(
    'readwrite',
    (store) => store.delete(id) as IDBRequest<undefined>,
  );
}

export async function saveAccountProject(input: {
  content: Record<string, unknown>;
  id?: string;
  kind: EditorKind;
  name: string;
  revision?: number;
}) {
  if (!getEditorToken()) throw new Error('账号未登录');
  const project = await api<EditorProject>(
    input.id ? `/projects/${input.id}` : '/projects',
    {
      body: JSON.stringify({
        attemptId: getEditorContext()?.attemptId,
        content: input.content,
        kind: input.kind,
        name: input.name,
        practiceAttemptId: getEditorContext()?.practiceAttemptId,
        practiceQuestionId: getEditorContext()?.practiceQuestionId,
        revision: input.revision ?? 0,
      }),
      method: input.id ? 'PUT' : 'POST',
    },
  );
  return {
    ...project,
    content:
      typeof project.content === 'string'
        ? JSON.parse(project.content)
        : project.content,
  };
}

export async function saveProject(input: {
  content: Record<string, unknown>;
  id?: string;
  kind: EditorKind;
  name: string;
  revision?: number;
}) {
  return getEditorToken() ? saveAccountProject(input) : saveLocalProject(input);
}
