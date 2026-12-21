import { HttpError, request } from "./api";
import { kv } from "./store";

/**
 * Everything a driver does at the door is written here first and then sent.
 * Each action carries an idempotency key, so resending after a dropped
 * connection never records a delivery twice on the server.
 */
export interface OutboxItem {
  id: string;
  orderId?: string;
  routeId?: string;
  kind: "deliver" | "fail" | "start" | "complete" | "photo";
  path: string;
  body?: unknown;
  createdAt: number;
  state: "pending" | "rejected";
  error?: string;
}

const KEY = "outbox";
type Listener = (items: OutboxItem[]) => void;
const listeners = new Set<Listener>();

export async function list(): Promise<OutboxItem[]> {
  return (await kv.get<OutboxItem[]>(KEY)) ?? [];
}

async function save(items: OutboxItem[]) {
  await kv.set(KEY, items);
  listeners.forEach((l) => l(items));
}

export function subscribe(l: Listener) {
  listeners.add(l);
  list().then(l);
  return () => {
    listeners.delete(l);
  };
}

export async function enqueue(item: Omit<OutboxItem, "createdAt" | "state">) {
  await save([...(await list()), { ...item, createdAt: Date.now(), state: "pending" }]);
  return flush();
}

export async function dismiss(id: string) {
  await save((await list()).filter((i) => i.id !== id));
}

let flushing: Promise<void> | null = null;

/** Sends pending items in order. Stops at the first network failure and tries again later. */
export function flush(): Promise<void> {
  flushing ??= (async () => {
    try {
      for (const item of await list()) {
        if (item.state !== "pending") continue;
        try {
          await request(item.path, { method: "POST", body: item.kind === "photo" ? photoForm(item.body as PhotoBody) : item.body });
          await save((await list()).filter((i) => i.id !== item.id));
        } catch (e) {
          if (!(e instanceof HttpError) || e.status === 401 || e.status === 429 || e.status >= 500) break; // try again later
          // The server said no (wrong code, already delivered...): keep it so the driver sees why.
          await save((await list()).map((i) => (i.id === item.id ? { ...i, state: "rejected" as const, error: e.message } : i)));
        }
      }
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

/** A photo waiting to upload. The image is kept as a Blob in IndexedDB until it is sent. */
export interface PhotoBody { idempotencyKey: string; takenAt: string; blob: Blob }

function photoForm(b: PhotoBody) {
  const f = new FormData();
  f.set("idempotencyKey", b.idempotencyKey);
  f.set("takenAt", b.takenAt);
  f.set("photo", b.blob, "photo.jpg");
  return f;
}

export function startAutoFlush() {
  addEventListener("online", () => void flush());
  setInterval(() => navigator.onLine && void flush(), 30_000);
  void flush();
}

export function newKey() {
  return crypto.randomUUID();
}
