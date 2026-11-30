"use client";

/**
 * Failed account writes are kept on the device and replayed the next time the
 * matching kitchen data loads. The local copy stays usable in the meantime.
 */
export type SyncStatus = "synced" | "queued" | "local";

export type SyncOperation = {
  id: string;
  kind:
    | "plan-insert"
    | "plan-delete"
    | "plan-pin"
    | "plan-remove-item"
    | "pantry-add"
    | "pantry-remove"
    | "pantry-update"
    | "grocery-set";
  payload: Record<string, unknown>;
  createdAt: string;
};

type Executor = (op: SyncOperation) => Promise<void>;

const KEY = "pantrypal.sync.queue.v1";
const executors = new Map<SyncOperation["kind"], Executor>();
let flushing: Promise<{ flushed: number; pending: number }> | null = null;

function read(): SyncOperation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as SyncOperation[]) : [];
  } catch {
    return [];
  }
}

function write(ops: SyncOperation[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(ops.slice(0, 200)));
  } catch {
    // Storage blocked; the current page still holds the optimistic copy.
  }
}

/** Each kitchen module registers the kinds it knows how to replay. */
export function registerSyncExecutor(
  kinds: SyncOperation["kind"][],
  next: Executor,
): void {
  for (const kind of kinds) executors.set(kind, next);
}

function operationKey(op: SyncOperation): string {
  const p = op.payload;
  return [op.kind, p.id ?? p.planId ?? "", p.itemName ?? ""].join(":");
}

/** Keeps only the newest operation for the same row/toggle. */
export function queueSync(
  kind: SyncOperation["kind"],
  payload: Record<string, unknown>,
): SyncStatus {
  const op: SyncOperation = {
    id: crypto.randomUUID(),
    kind,
    payload,
    createdAt: new Date().toISOString(),
  };
  const key = operationKey(op);
  const pending = read().filter((item) => operationKey(item) !== key);
  write([...pending, op]);
  return "queued";
}

export function pendingSyncCount(): number {
  return read().length;
}

/** Sign-out drops another cook's pending writes with the rest of the device data. */
export function clearSyncQueue(): void {
  clearQueueStorage();
}

function clearQueueStorage(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Storage blocked; nothing queued can be replayed anyway.
  }
}

/** Replays queued writes in order. A failed op stays queued for next time. */
export async function flushSyncQueue(): Promise<{ flushed: number; pending: number }> {
  if (flushing) return flushing;
  flushing = (async () => {
    const ops = read();
    const remaining: SyncOperation[] = [];
    let flushed = 0;
    for (const op of ops) {
      try {
        const run = executors.get(op.kind);
        if (!run) throw new Error("No handler for queued kitchen write.");
        await run(op);
        flushed += 1;
      } catch {
        remaining.push(op);
      }
    }
    write(remaining);
    return { flushed, pending: remaining.length };
  })();
  try {
    return await flushing;
  } finally {
    flushing = null;
  }
}
