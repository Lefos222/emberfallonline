/**
 * Last-known contents of the windows that read from the game server, kept for the session so a
 * window or one of its tabs opens on the data it showed a moment ago and refreshes quietly in the
 * background, instead of flashing a loading line every time it is opened.
 *
 * Keys are scoped per hero by the caller (`guild-events:<heroId>`), so switching characters never
 * shows another hero's rows. Nothing here is persisted: a refresh starts cold.
 */
const cache = new Map<string, unknown>();
const inFlight = new Map<string, Promise<unknown>>();

/** The last value stored for a window, or undefined when it has never been loaded. */
export function readPanel<T>(key: string): T | undefined {
  return cache.get(key) as T | undefined;
}

/** Store a window's fresh contents and hand them back for the caller's state. */
export function writePanel<T>(key: string, value: T): T {
  cache.set(key, value);
  return value;
}

/**
 * Load a window's data through the cache. A request already running for that window is shared, so
 * a prefetched window and the component that opens onto it never ask the server twice.
 */
export function loadPanel<T>(key: string, load: () => Promise<T>): Promise<T> {
  const running = inFlight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const request = (async () => {
    try {
      return writePanel(key, await load());
    } finally {
      inFlight.delete(key);
    }
  })();
  inFlight.set(key, request);
  return request;
}

/** Warm a window before it is opened. Failures are silent and simply leave the window cold. */
export function prefetchPanel<T>(key: string, load: () => Promise<T>): void {
  if (cache.has(key)) return;
  void loadPanel(key, load).catch(() => undefined);
}
