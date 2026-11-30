// Readies the 3D view while a page is idle, so it opens without a wait. The scene's code is
// fetched by the browser, then each step of its preparation runs in a slot of its own, so none
// holds the main thread for a long task, and a visitor who asks to save data or is on a slow
// connection gets nothing prepared.

const SLOW_CONNECTIONS = ['slow-2g', '2g'];

// Whether this visitor's browser and connection are fit for preparing the scene ahead of time.
export function canPrepare({ webgl2, connection }) {
  if (!webgl2) return false;
  if (connection?.saveData) return false;
  return !SLOW_CONNECTIONS.includes(connection?.effectiveType);
}

// Runs a callback when the browser is idle, within the timeout, or after the timeout where idle callbacks are absent.
function whenIdle(run, timeout) {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(run, timeout);
  return () => clearTimeout(id);
}

// Whether the page's context can draw WebGL2, tested on a canvas that is dropped at once.
function hasWebgl2() {
  if (typeof window.WebGL2RenderingContext === 'undefined') return false;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2');
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(context);
}

const IDLE_TIMEOUT_MS = 4000;

/**
 * Prepares the scene for the basemap in idle slots once the page has loaded: the chunk's import,
 * then one step per slot. Returns a function that stops it between steps.
 */
export function prepareWhenIdle(baseId) {
  if (!canPrepare({ webgl2: hasWebgl2(), connection: navigator.connection })) return () => {};
  let cancel = () => {};
  let stopped = false;
  const runSteps = steps => {
    const [step, ...rest] = steps;
    if (stopped || !step) return;
    cancel = whenIdle(() => {
      step();
      runSteps(rest);
    }, IDLE_TIMEOUT_MS);
  };
  const start = () => {
    cancel = whenIdle(() => {
      import('./Site3D').then(site => {
        if (!stopped) runSteps(site.prepareSteps(baseId));
      });
    }, IDLE_TIMEOUT_MS);
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
  return () => {
    stopped = true;
    cancel();
    window.removeEventListener('load', start);
  };
}
