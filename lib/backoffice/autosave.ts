/**
 * Automatic saving for the assessment wizard: one save at a time, a debounce
 * after typing, a periodic save while there are unsaved answers, and a copy of
 * the unsaved answers in this browser in case the tab or the session is lost.
 */

/** Save this long after the last change. */
export const AUTOSAVE_DEBOUNCE_MS = 3_000;
/** And at least this often while answers are unsaved. */
export const AUTOSAVE_INTERVAL_MS = 60_000;

/**
 * Runs `save` one call at a time. A call made while a save runs waits for it
 * and then runs once more with the latest argument, however many calls came
 * meanwhile; they all get that next run's result.
 */
export function createSaveQueue<A, T>(save: (arg?: A) => Promise<T>) {
  let running: Promise<T> | null = null;
  let queued: Promise<T> | null = null;
  let queuedArg: A | undefined;

  function start(arg?: A): Promise<T> {
    const run = save(arg);
    running = run;
    const done = () => {
      if (running === run) running = null;
    };
    run.then(done, done);
    return run;
  }

  return {
    run(arg?: A): Promise<T> {
      if (!running) return start(arg);
      queuedArg = arg;
      if (!queued) {
        const ignore = () => undefined;
        queued = running.then(ignore, ignore).then(() => {
          queued = null;
          return start(queuedArg);
        });
      }
      return queued;
    },
    isBusy: () => running !== null || queued !== null,
  };
}

/**
 * Calls `save` `debounceMs` after the last `changed()`, and every `intervalMs`
 * — each time only when `shouldSave()` says there is something to save.
 */
export function createAutosave(options: {
  save: () => unknown;
  shouldSave: () => boolean;
  debounceMs?: number;
  intervalMs?: number;
}) {
  const { debounceMs = AUTOSAVE_DEBOUNCE_MS, intervalMs = AUTOSAVE_INTERVAL_MS } = options;
  let debounce: ReturnType<typeof setTimeout> | null = null;
  const fire = () => {
    if (options.shouldSave()) void options.save();
  };
  const interval = setInterval(fire, intervalMs);

  function cancel() {
    if (debounce) clearTimeout(debounce);
    debounce = null;
  }

  return {
    changed() {
      cancel();
      debounce = setTimeout(() => {
        debounce = null;
        fire();
      }, debounceMs);
    },
    cancel,
    dispose() {
      cancel();
      clearInterval(interval);
    },
  };
}

/**
 * Unsaved sections, each with the number of its last change. Whether a save
 * could achieve anything: some section changed since the server last refused it.
 */
export function hasNewWork(
  pending: Partial<Record<string, number>>,
  refused: Partial<Record<string, number>>,
): boolean {
  return Object.entries(pending).some(([section, change]) => refused[section] !== change);
}

// ---- Sections the server didn't save (PATCH ?partial=true) --------------------

/** One entry of `data.notSaved` (RR 25.1). */
export type NotSavedItem = { section: string; field: string; code: string | null; message: string };

/**
 * Well-formed `notSaved` entries, with `field` as a full error path
 * (`household.totalMembers`), whether the server sent it with or without the
 * section in front.
 */
export function notSavedItems(value: unknown): NotSavedItem[] {
  if (!Array.isArray(value)) return [];
  const items: NotSavedItem[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const raw = entry as Record<string, unknown>;
    if (typeof raw.section !== "string" || !raw.section) continue;
    const section = raw.section;
    const field = typeof raw.field === "string" && raw.field ? raw.field : "";
    const path = !field
      ? section
      : field === section || field.startsWith(`${section}.`) || field.startsWith(`${section}[`)
        ? field
        : `${section}.${field}`;
    items.push({
      section,
      field: path,
      code: typeof raw.code === "string" ? raw.code : null,
      message: typeof raw.message === "string" && raw.message ? raw.message : "Not saved",
    });
  }
  return items;
}

/** The not-saved messages by field path, for showing on the inputs. */
export function notSavedErrors(items: NotSavedItem[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const item of items) {
    if (!map[item.field]) map[item.field] = item.message;
  }
  return map;
}

// ---- Copy of unsaved answers in this browser ----------------------------------

export const DRAFT_BACKUP_PREFIX = "ezac_assessment_draft:";

/** The unsaved sections of one assessment, as last typed, and when. */
export type DraftBackup = {
  /** Milliseconds since the epoch of the last change. */
  savedAt: number;
  sections: Record<string, unknown>;
};

type BackupStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

function defaultStorage(): BackupStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function draftBackupKey(assessmentId: string) {
  return `${DRAFT_BACKUP_PREFIX}${assessmentId}`;
}

export function writeDraftBackup(
  assessmentId: string,
  sections: Record<string, unknown>,
  savedAt = Date.now(),
  storage = defaultStorage(),
) {
  try {
    storage?.setItem(draftBackupKey(assessmentId), JSON.stringify({ savedAt, sections } satisfies DraftBackup));
  } catch {
    // Storage full or blocked: the answers are still on screen and saved to the server.
  }
}

export function readDraftBackup(assessmentId: string, storage = defaultStorage()): DraftBackup | null {
  try {
    const raw = storage?.getItem(draftBackupKey(assessmentId));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<DraftBackup> | null;
    if (!value || typeof value.savedAt !== "number" || !value.sections || typeof value.sections !== "object") {
      return null;
    }
    return { savedAt: value.savedAt, sections: value.sections };
  } catch {
    return null;
  }
}

export function clearDraftBackup(assessmentId: string, storage = defaultStorage()) {
  try {
    storage?.removeItem(draftBackupKey(assessmentId));
  } catch {
    // Nothing more to do.
  }
}

/** Remove every assessment's copy: on sign-out, since branch PCs are shared. */
export function clearAllDraftBackups(storage = defaultStorage()) {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key?.startsWith(DRAFT_BACKUP_PREFIX)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Storage blocked: nothing was kept there either.
  }
}

/**
 * Whether to offer "Restore unsaved answers": the copy has answers and was
 * written after the server's last change (or the server's time is unknown).
 */
export function shouldOfferRestore(backup: DraftBackup | null, serverUpdatedAt: string | null | undefined): boolean {
  if (!backup || Object.keys(backup.sections).length === 0) return false;
  const server = serverUpdatedAt ? Date.parse(serverUpdatedAt) : Number.NaN;
  if (Number.isNaN(server)) return true;
  return backup.savedAt > server;
}
