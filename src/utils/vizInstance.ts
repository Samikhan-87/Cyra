import { instance } from '@viz-js/viz';

type VizInstance = Awaited<ReturnType<typeof instance>>;

let cachedVizPromise: Promise<VizInstance> | null = null;

/**
 * Returns a single shared Graphviz WASM instance across the entire app
 * so repeated diagram renders reuse one WASM heap cleanly.
 */
export function getVizInstance(): Promise<VizInstance> {
  if (!cachedVizPromise) {
    cachedVizPromise = instance().catch((err) => {
      cachedVizPromise = null;
      throw err;
    });
  }
  return cachedVizPromise;
}
