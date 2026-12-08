// Debounced saver for the editor: every change calls `schedule`, and only the
// last value is saved after `delay` ms of quiet. Saves never overlap; a change
// made while saving is saved right after.
export interface Autosave<T> {
  schedule(value: T): void;
  /** Saves now whatever is pending. */
  flush(): Promise<void>;
  cancel(): void;
  readonly pending: boolean;
}

export function createAutosave<T>(save: (value: T) => Promise<unknown>, delay = 800): Autosave<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let next: { value: T } | undefined;
  let running: Promise<void> | undefined;

  const drain = async (): Promise<void> => {
    clearTimeout(timer);
    timer = undefined;
    if (running) {
      await running;
      return drain();
    }
    if (!next) return;
    const { value } = next;
    next = undefined;
    running = save(value).then(
      () => undefined,
      () => undefined,
    );
    await running;
    running = undefined;
    if (next) return drain();
  };

  return {
    schedule(value) {
      next = { value };
      clearTimeout(timer);
      timer = setTimeout(() => void drain(), delay);
    },
    flush: drain,
    cancel() {
      clearTimeout(timer);
      timer = undefined;
      next = undefined;
    },
    get pending() {
      return Boolean(next || running);
    },
  };
}
