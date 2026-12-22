/** Run jobs at most `most` at a time. When a place frees, the waiting job with the smallest `far()` goes next, measured
 *  then, not when it was asked for: you may have walked since. Ties go in the order they were asked. */
export function nearestFirst(most: number) {
  const waiting: { far: () => number; go: () => Promise<void> }[] = [];
  let running = 0;
  const next = () => {
    if (running >= most || !waiting.length) return;
    const far = waiting.map((w) => w.far());
    const [job] = waiting.splice(far.indexOf(Math.min(...far)), 1);
    running++;
    void job!.go().finally(() => { running--; next(); });
  };
  return <T>(far: () => number, job: () => Promise<T>): Promise<T> => new Promise<T>((done, fail) => {
    // Never before the caller has its promise.
    waiting.push({ far, go: () => Promise.resolve().then(job).then(done, fail) });
    next();
  });
}
