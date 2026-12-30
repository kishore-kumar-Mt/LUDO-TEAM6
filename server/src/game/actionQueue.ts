/**
 * Per-room serialized FIFO action queue so concurrent socket events
 * for the same room are always processed strictly one at a time.
 */
export class RoomActionQueue {
  private chains = new Map<string, Promise<void>>();

  public enqueue<T>(roomCode: string, task: () => Promise<T> | T): Promise<T> {
    const prev = this.chains.get(roomCode) ?? Promise.resolve();
    const run = prev.then(task, task);
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    this.chains.set(roomCode, tail);
    tail.finally(() => {
      if (this.chains.get(roomCode) === tail) {
        this.chains.delete(roomCode);
      }
    });
    return run;
  }
}
