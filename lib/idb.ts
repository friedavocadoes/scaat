const DB_NAME = "scaat-e2ee";
const STORE = "keys";
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available"));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = run(tx.objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function idbSet(key: string, value: unknown) {
  await withStore("readwrite", (store) => store.put(value, key));
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  return withStore<T | undefined>("readonly", (store) => store.get(key));
}

export async function idbDelete(key: string) {
  await withStore("readwrite", (store) => store.delete(key));
}

const identityKey = (userId: string) => `identity:${userId}`;

export async function cacheIdentityKey(userId: string, privateKey: CryptoKey) {
  await idbSet(identityKey(userId), privateKey);
}

export async function getCachedIdentityKey(
  userId: string,
): Promise<CryptoKey | undefined> {
  return idbGet<CryptoKey>(identityKey(userId));
}

export async function clearIdentityKey(userId: string) {
  await idbDelete(identityKey(userId));
}
