// Autosave queue: one request at a time per question, newest value wins, failures stay queued for retry.
export function createSaver(send, onStatus = () => {}, startRevision = 0) {
  const pending = new Map(); // questionId -> { answer, revision }
  // grows across page reloads, so the server can ignore older saves
  let revision = Math.max(Date.now(), startRevision);
  let running = null;

  async function drain() {
    let failure = null;
    onStatus("saving");
    for (const id of [...pending.keys()]) {
      const item = pending.get(id);
      try {
        await send(id, item.answer, item.revision);
        if (pending.get(id) === item) pending.delete(id);
      } catch (err) {
        failure = err;
      }
    }
    onStatus(failure ? "failed" : pending.size ? "unsaved" : "saved");
    if (failure) throw failure;
  }

  return {
    set(id, answer) {
      revision += 1;
      pending.set(id, { answer, revision });
      onStatus("unsaved");
    },
    /** A revision for a request sent outside the queue ("Submit answer"). */
    next() {
      revision += 1;
      return revision;
    },
    get size() {
      return pending.size;
    },
    /** Resolves only when everything queued has reached the server. */
    async flush() {
      while (running) await running.catch(() => {});
      while (pending.size) {
        running = drain();
        try {
          await running;
        } finally {
          running = null;
        }
      }
    },
  };
}
