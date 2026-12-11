import type { Project, ProjectKind } from './types';

const DB_NAME = 'stem86-platform';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('projects')) {
        const store = db.createObjectStore('projects', { keyPath: 'id' });
        store.createIndex('kind', 'kind');
        store.createIndex('updatedAt', 'updatedAt');
      }
      if (!db.objectStoreNames.contains('preferences')) {
        db.createObjectStore('preferences', { keyPath: 'key' });
      }
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function transact<T>(
  storeName: string,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const request = action(transaction.objectStore(storeName));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => db.close();
  });
}

export async function listLocalProjects(): Promise<Project[]> {
  const rows = await transact<Project[]>(
    'projects',
    'readonly',
    (store) => store.getAll() as IDBRequest<Project[]>,
  );
  return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveLocalProject(input: {
  content: Record<string, unknown>;
  id?: string;
  kind: ProjectKind;
  name: string;
  revision?: number;
}): Promise<Project> {
  const project: Project = {
    content: input.content,
    id: input.id ?? crypto.randomUUID(),
    kind: input.kind,
    name: input.name,
    revision: (input.revision ?? 0) + 1,
    updatedAt: new Date().toISOString(),
  };
  await transact('projects', 'readwrite', (store) =>
    store.put(project) as IDBRequest<IDBValidKey>,
  );
  return project;
}

export async function removeLocalProject(id: string) {
  await transact('projects', 'readwrite', (store) =>
    store.delete(id) as IDBRequest<undefined>,
  );
}

export async function setLocalPreference(key: string, value: unknown) {
  await transact('preferences', 'readwrite', (store) =>
    store.put({ key, value }) as IDBRequest<IDBValidKey>,
  );
}

export async function getLocalPreference<T>(
  key: string,
): Promise<null | T> {
  const row = await transact<{ key: string; value: T } | undefined>(
    'preferences',
    'readonly',
    (store) => store.get(key) as IDBRequest<undefined | { key: string; value: T }>,
  );
  return row?.value ?? null;
}
