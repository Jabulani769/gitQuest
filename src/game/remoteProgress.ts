import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Remote progress mirror (ADR 0003). Supabase is a monitoring copy of the
 * local save, never the source of truth for gameplay: every operation here is
 * fire-and-forget and failures only leave a record in the retry queue.
 */

export const PROGRESS_QUEUE_KEY = "gitquest:v1:progress-queue";

export type ProgressStatus = "started" | "completed";

export interface ProgressInput {
  readonly challengeId: string;
  readonly status: ProgressStatus;
  readonly evidence?: Record<string, unknown>;
  readonly hintsUsed?: number;
  readonly attempts?: number;
}

/** Minimal storage surface, so tests need no browser and no real keys. */
export interface ProgressStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The network operations the adapter needs; Supabase implements them. */
export interface ProgressSink {
  ensurePlayer(displayName: string): Promise<void>;
  sendProgress(record: ProgressInput): Promise<void>;
}

export interface RemoteProgressOptions {
  readonly sink: ProgressSink | null;
  readonly storage?: ProgressStorage;
  readonly log?: (message: string) => void;
}

export interface RemoteProgress {
  ensurePlayer(displayName: string): Promise<void>;
  recordProgress(record: ProgressInput): void;
  flush(): Promise<void>;
}

const memoryFallback = new Map<string, string>();

function defaultStorage(): ProgressStorage {
  if (typeof localStorage !== "undefined") {
    return localStorage;
  }
  return {
    getItem: (key) => memoryFallback.get(key) ?? null,
    setItem: (key, value) => {
      memoryFallback.set(key, value);
    },
  };
}

function isProgressInput(value: unknown): value is ProgressInput {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.challengeId === "string" &&
    (candidate.status === "started" || candidate.status === "completed") &&
    (candidate.evidence === undefined ||
      (typeof candidate.evidence === "object" && candidate.evidence !== null)) &&
    (candidate.hintsUsed === undefined || typeof candidate.hintsUsed === "number") &&
    (candidate.attempts === undefined || typeof candidate.attempts === "number")
  );
}

function sameProgress(a: ProgressInput, b: ProgressInput): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function createRemoteProgress(options: RemoteProgressOptions): RemoteProgress {
  const { sink } = options;
  const storage = options.storage ?? defaultStorage();
  const log = options.log ?? ((message: string) => console.warn(message));

  let failureLogged = false;
  let flushing: Promise<void> | null = null;

  function reportFailure(): void {
    if (failureLogged) {
      return;
    }
    failureLogged = true;
    log("GitQuest: could not sync progress to the team lead; will retry later.");
  }

  function readQueue(): ProgressInput[] {
    try {
      const raw = storage.getItem(PROGRESS_QUEUE_KEY);
      if (raw === null) {
        return [];
      }
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(isProgressInput) : [];
    } catch {
      return [];
    }
  }

  function writeQueue(queue: readonly ProgressInput[]): void {
    try {
      storage.setItem(PROGRESS_QUEUE_KEY, JSON.stringify(queue));
    } catch {
      // Storage full or unavailable: the in-memory game keeps working.
    }
  }

  function enqueue(record: ProgressInput): void {
    // One entry per challenge: the latest status wins, matching the
    // unique (player_id, challenge_id) row on the server.
    const queue = readQueue().filter((item) => item.challengeId !== record.challengeId);
    queue.push(record);
    writeQueue(queue);
  }

  async function runFlush(): Promise<void> {
    if (sink === null) {
      return;
    }
    for (;;) {
      const next = readQueue()[0];
      if (next === undefined) {
        return;
      }
      try {
        await sink.sendProgress(next);
      } catch {
        reportFailure();
        return;
      }
      // Re-read: a newer update may have replaced this entry while sending.
      writeQueue(readQueue().filter((item) => !sameProgress(item, next)));
    }
  }

  function flush(): Promise<void> {
    if (flushing !== null) {
      return flushing;
    }
    flushing = runFlush().finally(() => {
      flushing = null;
    });
    return flushing;
  }

  return {
    ensurePlayer(displayName) {
      if (sink === null) {
        return Promise.resolve();
      }
      return sink
        .ensurePlayer(displayName)
        .then(() => flush())
        .catch(() => {
          reportFailure();
        });
    },
    recordProgress(record) {
      if (sink === null) {
        return;
      }
      try {
        enqueue(record);
      } catch {
        reportFailure();
        return;
      }
      void flush();
    },
    flush,
  };
}

function createSupabaseSink(client: SupabaseClient): ProgressSink {
  return {
    async ensurePlayer(displayName) {
      const { data: sessionData } = await client.auth.getSession();
      let playerId = sessionData.session?.user.id;
      if (playerId === undefined) {
        const { data, error } = await client.auth.signInAnonymously();
        if (error) {
          throw error;
        }
        playerId = data.user?.id;
      }
      if (playerId === undefined) {
        throw new Error("No anonymous player session");
      }
      const { error } = await client
        .from("players")
        .upsert({ id: playerId, display_name: displayName }, { onConflict: "id" });
      if (error) {
        throw error;
      }
    },
    async sendProgress(record) {
      const { data: sessionData } = await client.auth.getSession();
      const playerId = sessionData.session?.user.id;
      if (playerId === undefined) {
        throw new Error("No anonymous player session");
      }
      const { error } = await client.from("progress").upsert(
        {
          player_id: playerId,
          challenge_id: record.challengeId,
          status: record.status,
          evidence: record.evidence ?? {},
          hints_used: record.hintsUsed ?? 0,
          attempts: record.attempts ?? 0,
        },
        { onConflict: "player_id,challenge_id" },
      );
      if (error) {
        throw error;
      }
    },
  };
}

function readEnv(name: string): string | undefined {
  const value: unknown = import.meta.env[name];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

let shared: RemoteProgress | null = null;

/** Lazy singleton: without VITE_* env vars it is a no-op adapter. */
export function getRemoteProgress(): RemoteProgress {
  if (shared !== null) {
    return shared;
  }
  const url = readEnv("VITE_SUPABASE_URL");
  const key = readEnv("VITE_SUPABASE_PUBLISHABLE_KEY");
  if (url === undefined || key === undefined) {
    shared = createRemoteProgress({ sink: null });
  } else {
    const client = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
    shared = createRemoteProgress({ sink: createSupabaseSink(client) });
  }
  return shared;
}

let onlineListenerAttached = false;

/** Attach the retry-on-reconnect listener once and retry any saved queue. */
export function initRemoteProgress(): void {
  if (!onlineListenerAttached && typeof window !== "undefined") {
    onlineListenerAttached = true;
    window.addEventListener("online", () => {
      void getRemoteProgress().flush();
    });
  }
  void getRemoteProgress().flush();
}

export function ensurePlayer(displayName: string): Promise<void> {
  return getRemoteProgress().ensurePlayer(displayName);
}

export function recordProgress(record: ProgressInput): void {
  getRemoteProgress().recordProgress(record);
}

/** Called from the persistence seam so a queued update retries on every save. */
export function flushProgressQueue(): Promise<void> {
  return getRemoteProgress().flush();
}
