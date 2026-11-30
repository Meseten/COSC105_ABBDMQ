"use client";

/**
 * A small IndexedDB queue for writes made while the phone has no signal.
 * The screens still update optimistically; this is the safety net that
 * replays the write once `online` fires again.
 *
 * Queue kinds stay narrow on purpose: likes, comments and grocery ticks are
 * safe to retry because each write is idempotent or harmless when doubled.
 */

const DB_NAME = "coci-offline";
const STORE = "writes";

export type QueuedWrite =
  | { id: string; kind: "like"; createdAt: number; payload: { planId: string; userId: string; liked: boolean } }
  | {
      id: string;
      kind: "comment";
      createdAt: number;
      payload: { postId: string; userId: string; body: string; parentId: string | null };
    }
  | { id: string; kind: "tick"; createdAt: number; payload: { item: string; checked: boolean } };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function enqueueWrite(write: QueuedWrite): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(write);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listQueuedWrites(): Promise<QueuedWrite[]> {
  const db = await open();
  const rows = await new Promise<QueuedWrite[]>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as QueuedWrite[]);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

export async function removeQueuedWrite(id: string): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/**
 * Replay every queued write through the caller's handler. A failed item stays
 * queued for the next reconnect; a successful one is removed.
 */
export async function flushQueue(
  handler: (write: QueuedWrite) => Promise<void>,
): Promise<{ flushed: number; left: number }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    const left = (await listQueuedWrites()).length;
    return { flushed: 0, left };
  }
  let flushed = 0;
  for (const write of await listQueuedWrites()) {
    try {
      await handler(write);
      await removeQueuedWrite(write.id);
      flushed += 1;
    } catch {
      // stop at the first failure so ordering stays honest
      break;
    }
  }
  return { flushed, left: (await listQueuedWrites()).length };
}
