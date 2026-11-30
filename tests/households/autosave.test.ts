import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_IDLE_MINUTES, MAX_IDLE_MINUTES, idleMinutes, keepAliveDue } from "@/lib/auth/idle";
import {
  clearAllDraftBackups,
  clearDraftBackup,
  createAutosave,
  createSaveQueue,
  draftBackupKey,
  hasNewWork,
  notSavedErrors,
  notSavedItems,
  readDraftBackup,
  shouldOfferRestore,
  writeDraftBackup,
} from "@/lib/backoffice/autosave";

/** A save that stays open until the test settles it. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

class MemoryStorage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
}

describe("createSaveQueue", () => {
  it("runs one save at a time and queues a single follow-up with the latest argument", async () => {
    const calls: (string | undefined)[] = [];
    const pending: ReturnType<typeof deferred<string>>[] = [];
    const queue = createSaveQueue<string, string>((arg) => {
      calls.push(arg);
      const next = deferred<string>();
      pending.push(next);
      return next.promise;
    });

    const first = queue.run("a");
    const second = queue.run("b");
    const third = queue.run("c");
    expect(calls).toEqual(["a"]);
    expect(second).toBe(third);
    expect(queue.isBusy()).toBe(true);

    pending[0].resolve("first");
    await expect(first).resolves.toBe("first");
    await vi.waitFor(() => expect(calls).toEqual(["a", "c"]));
    pending[1].resolve("second");
    await expect(third).resolves.toBe("second");
    expect(queue.isBusy()).toBe(false);
  });

  it("still runs the queued save when the one before it fails", async () => {
    const results = [Promise.reject(new Error("offline")), Promise.resolve("ok")];
    const queue = createSaveQueue(() => results.shift()!);
    const first = queue.run();
    const second = queue.run();
    await expect(first).rejects.toThrow("offline");
    await expect(second).resolves.toBe("ok");
  });
});

describe("createAutosave", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("saves 3 seconds after the last change, not after every keystroke", () => {
    const save = vi.fn();
    const autosave = createAutosave({ save, shouldSave: () => true });
    autosave.changed();
    vi.advanceTimersByTime(2_000);
    autosave.changed();
    vi.advanceTimersByTime(2_999);
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(save).toHaveBeenCalledTimes(1);
    autosave.dispose();
  });

  it("saves every minute while there is something to save, and stops when told", () => {
    let dirty = true;
    const save = vi.fn();
    const autosave = createAutosave({ save, shouldSave: () => dirty });
    vi.advanceTimersByTime(60_000);
    expect(save).toHaveBeenCalledTimes(1);
    dirty = false;
    vi.advanceTimersByTime(120_000);
    expect(save).toHaveBeenCalledTimes(1);
    autosave.dispose();
    dirty = true;
    vi.advanceTimersByTime(60_000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("skips the debounced save while saving is blocked (a conflict or an ended session)", () => {
    const save = vi.fn();
    const autosave = createAutosave({ save, shouldSave: () => false });
    autosave.changed();
    vi.advanceTimersByTime(5_000);
    expect(save).not.toHaveBeenCalled();
    autosave.dispose();
  });
});

describe("hasNewWork", () => {
  it("is false when every unsaved section is still as the server refused it", () => {
    expect(hasNewWork({}, {})).toBe(false);
    expect(hasNewWork({ household: 3 }, { household: 3 })).toBe(false);
    expect(hasNewWork({ household: 4 }, { household: 3 })).toBe(true);
    expect(hasNewWork({ household: 3, housing: 5 }, { household: 3 })).toBe(true);
  });
});

describe("notSavedItems", () => {
  it("reads data.notSaved with full field paths", () => {
    const items = notSavedItems([
      { section: "household", field: "household.childrenCount", code: "AGE_BANDS_DO_NOT_SUM", message: "must add up" },
      { section: "household", field: "household.members[2].age", code: "OUT_OF_RANGE", message: "too old" },
      { section: "housing", field: "housing.rooms", message: "" },
      { section: "debt" },
      { field: "no section" },
      null,
    ]);
    expect(items).toEqual([
      { section: "household", field: "household.childrenCount", code: "AGE_BANDS_DO_NOT_SUM", message: "must add up" },
      { section: "household", field: "household.members[2].age", code: "OUT_OF_RANGE", message: "too old" },
      { section: "housing", field: "housing.rooms", code: null, message: "Not saved" },
      { section: "debt", field: "debt", code: null, message: "Not saved" },
    ]);
    expect(notSavedErrors(items)["household.childrenCount"]).toBe("must add up");
    expect(notSavedItems(undefined)).toEqual([]);
  });
});

describe("draft backup", () => {
  it("writes, reads and clears one assessment's copy", () => {
    const storage = new MemoryStorage();
    writeDraftBackup("17", { housing: { rooms: 2 } }, 1_000, storage);
    expect(storage.getItem(draftBackupKey("17"))).not.toBeNull();
    expect(readDraftBackup("17", storage)).toEqual({ savedAt: 1_000, sections: { housing: { rooms: 2 } } });
    clearDraftBackup("17", storage);
    expect(readDraftBackup("17", storage)).toBeNull();
  });

  it("ignores a broken copy", () => {
    const storage = new MemoryStorage();
    storage.setItem(draftBackupKey("17"), "{not json");
    expect(readDraftBackup("17", storage)).toBeNull();
    storage.setItem(draftBackupKey("17"), JSON.stringify({ sections: {} }));
    expect(readDraftBackup("17", storage)).toBeNull();
  });

  it("clears every assessment's copy on sign-out and leaves other keys alone", () => {
    const storage = new MemoryStorage();
    writeDraftBackup("1", { housing: {} }, 1, storage);
    writeDraftBackup("2", { debt: {} }, 1, storage);
    storage.setItem("ezac_last_activity", "5");
    clearAllDraftBackups(storage);
    expect(readDraftBackup("1", storage)).toBeNull();
    expect(readDraftBackup("2", storage)).toBeNull();
    expect(storage.getItem("ezac_last_activity")).toBe("5");
  });

  it("clears the browser's storage by default", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("window", { localStorage: storage });
    try {
      writeDraftBackup("9", { housing: {} });
      expect(storage.length).toBe(1);
      clearAllDraftBackups();
      expect(storage.length).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("shouldOfferRestore", () => {
  const backup = { savedAt: Date.parse("2026-11-27T10:00:00Z"), sections: { housing: { rooms: 2 } } };

  it("offers a copy newer than the server's last change", () => {
    expect(shouldOfferRestore(backup, "2026-11-27T09:59:00Z")).toBe(true);
  });

  it("doesn't offer a copy the server has already caught up with", () => {
    expect(shouldOfferRestore(backup, "2026-11-27T10:00:00Z")).toBe(false);
    expect(shouldOfferRestore(backup, "2026-11-27T10:05:00Z")).toBe(false);
  });

  it("offers it when the server's time is unknown, never an empty copy", () => {
    expect(shouldOfferRestore(backup, null)).toBe(true);
    expect(shouldOfferRestore(backup, "not a date")).toBe(true);
    expect(shouldOfferRestore({ savedAt: backup.savedAt, sections: {} }, null)).toBe(false);
    expect(shouldOfferRestore(null, null)).toBe(false);
  });
});

describe("idle sign-out settings", () => {
  it("reads NEXT_PUBLIC_IDLE_MINUTES and keeps it under the backend's 60-minute limit", () => {
    expect(idleMinutes(undefined)).toBe(DEFAULT_IDLE_MINUTES);
    expect(idleMinutes("")).toBe(DEFAULT_IDLE_MINUTES);
    expect(idleMinutes("abc")).toBe(DEFAULT_IDLE_MINUTES);
    expect(idleMinutes("0")).toBe(DEFAULT_IDLE_MINUTES);
    expect(idleMinutes(" 30 ")).toBe(30);
    expect(idleMinutes("30.7")).toBe(30);
    expect(idleMinutes("90")).toBe(MAX_IDLE_MINUTES);
    expect(MAX_IDLE_MINUTES).toBeLessThan(60);
  });

  it("renews the session at most every 5 minutes", () => {
    expect(keepAliveDue(4 * 60_000, 0)).toBe(false);
    expect(keepAliveDue(5 * 60_000, 0)).toBe(true);
  });
});
