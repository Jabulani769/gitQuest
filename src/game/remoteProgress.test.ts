import { describe, expect, it, vi } from "vitest";
import {
  createRemoteProgress,
  PROGRESS_QUEUE_KEY,
  type ProgressInput,
  type ProgressSink,
  type ProgressStorage,
} from "./remoteProgress.ts";

function memoryStorage(initial: Record<string, string> = {}): ProgressStorage & {
  readonly data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function fakeSink() {
  const sent: ProgressInput[] = [];
  const names: string[] = [];
  let failures = 0;
  const sink: ProgressSink = {
    ensurePlayer: async (name) => {
      names.push(name);
    },
    sendProgress: async (record) => {
      if (failures > 0) {
        failures -= 1;
        throw new Error("offline");
      }
      sent.push(record);
    },
  };
  return {
    sink,
    sent,
    names,
    failNext: (count = 1) => {
      failures = count;
    },
  };
}

function queued(storage: ProgressStorage): ProgressInput[] {
  return JSON.parse(storage.getItem(PROGRESS_QUEUE_KEY) ?? "[]") as ProgressInput[];
}

const record: ProgressInput = {
  challengeId: "mission-01",
  status: "completed",
  evidence: { commit: true },
  hintsUsed: 1,
  attempts: 2,
};

describe("remote progress adapter", () => {
  it("does nothing without a configured client (missing env)", async () => {
    const storage = memoryStorage();
    const adapter = createRemoteProgress({ sink: null, storage });

    adapter.recordProgress(record);
    await adapter.ensurePlayer("Ada");
    await adapter.flush();

    expect(storage.data.size).toBe(0);
  });

  it("sends a record and clears the retry queue", async () => {
    const storage = memoryStorage();
    const { sink, sent } = fakeSink();
    const adapter = createRemoteProgress({ sink, storage });

    adapter.recordProgress(record);
    await adapter.flush();

    expect(sent).toEqual([record]);
    expect(queued(storage)).toEqual([]);
  });

  it("keeps a failed record queued and retries it on the next flush", async () => {
    const storage = memoryStorage();
    const { sink, sent, failNext } = fakeSink();
    const adapter = createRemoteProgress({ sink, storage });

    failNext();
    adapter.recordProgress(record);
    await adapter.flush();
    expect(sent).toEqual([]);
    expect(queued(storage)).toEqual([record]);

    await adapter.flush();
    expect(sent).toEqual([record]);
    expect(queued(storage)).toEqual([]);
  });

  it("logs a sync failure only once", async () => {
    const storage = memoryStorage();
    const { sink, failNext } = fakeSink();
    const log = vi.fn();
    const adapter = createRemoteProgress({ sink, storage, log });

    failNext(10);
    adapter.recordProgress(record);
    await adapter.flush();
    await adapter.flush();

    expect(log).toHaveBeenCalledTimes(1);
  });

  it("keeps only the latest update per challenge", async () => {
    const storage = memoryStorage();
    const { sink, sent, failNext } = fakeSink();
    const adapter = createRemoteProgress({ sink, storage });

    failNext();
    adapter.recordProgress({ challengeId: "mission-01", status: "started" });
    adapter.recordProgress({ challengeId: "mission-01", status: "completed" });
    await adapter.flush();

    expect(queued(storage)).toHaveLength(1);
    expect(queued(storage)[0]?.status).toBe("completed");

    await adapter.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.status).toBe("completed");
  });

  it("flushes a queue left behind by a previous session", async () => {
    const storage = memoryStorage({ [PROGRESS_QUEUE_KEY]: JSON.stringify([record]) });
    const { sink, sent } = fakeSink();
    const adapter = createRemoteProgress({ sink, storage });

    await adapter.flush();

    expect(sent).toEqual([record]);
    expect(queued(storage)).toEqual([]);
  });

  it("ignores a malformed queue instead of throwing", async () => {
    const storage = memoryStorage({ [PROGRESS_QUEUE_KEY]: "{not json" });
    const { sink, sent } = fakeSink();
    const adapter = createRemoteProgress({ sink, storage });

    await expect(adapter.flush()).resolves.toBeUndefined();
    expect(sent).toEqual([]);
  });

  it("never throws into gameplay when storage or the network fails", async () => {
    const storage: ProgressStorage = {
      getItem: () => {
        throw new Error("storage unavailable");
      },
      setItem: () => {
        throw new Error("storage unavailable");
      },
    };
    const { sink } = fakeSink();
    const adapter = createRemoteProgress({ sink, storage, log: () => {} });

    expect(() => adapter.recordProgress(record)).not.toThrow();
    await expect(adapter.flush()).resolves.toBeUndefined();
  });

  it("forwards the display name and then flushes queued progress", async () => {
    const storage = memoryStorage({ [PROGRESS_QUEUE_KEY]: JSON.stringify([record]) });
    const { sink, sent, names } = fakeSink();
    const adapter = createRemoteProgress({ sink, storage });

    await adapter.ensurePlayer("Ada");

    expect(names).toEqual(["Ada"]);
    expect(sent).toEqual([record]);
  });

  it("swallows ensurePlayer failures quietly", async () => {
    const storage = memoryStorage();
    const log = vi.fn();
    const sink: ProgressSink = {
      ensurePlayer: async () => {
        throw new Error("anonymous sign-in disabled");
      },
      sendProgress: async () => {},
    };
    const adapter = createRemoteProgress({ sink, storage, log });

    await expect(adapter.ensurePlayer("Ada")).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledTimes(1);
  });
});
