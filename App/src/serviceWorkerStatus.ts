export interface ServiceWorkerSnapshot {
  status: 'unsupported' | 'unregistered' | 'installing' | 'ready' | 'update-waiting' | 'failed';
  activeRelease: string | null;
  waitingRelease: string | null;
  error: string;
}

let snapshot: ServiceWorkerSnapshot = {
  status: 'serviceWorker' in navigator ? 'unregistered' : 'unsupported',
  activeRelease: null,
  waitingRelease: null,
  error: '',
};

let activeRegistration: ServiceWorkerRegistration | null = null;
const listeners = new Set<() => void>();

function emit(next: Partial<ServiceWorkerSnapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

export function subscribeServiceWorker(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getServiceWorkerSnapshot(): ServiceWorkerSnapshot {
  return snapshot;
}

function queryWorkerRelease(worker: ServiceWorker | null): Promise<string | null> {
  if (!worker) return Promise.resolve(null);
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve(null), 1500);
    channel.port1.onmessage = event => {
      window.clearTimeout(timer);
      const data = event.data as { release?: string } | null;
      resolve(typeof data?.release === 'string' ? data.release : null);
    };
    try {
      worker.postMessage({ type: 'GET_RELEASE' }, [channel.port2]);
    } catch {
      window.clearTimeout(timer);
      resolve(null);
    }
  });
}

async function syncRegistrationState(registration: ServiceWorkerRegistration) {
  activeRegistration = registration;
  const active = registration.active ?? navigator.serviceWorker.controller;
  const waiting = registration.waiting;
  const installing = registration.installing;

  const [activeRelease, waitingRelease] = await Promise.all([
    queryWorkerRelease(active),
    queryWorkerRelease(waiting),
  ]);

  if (waiting) {
    emit({ status: 'update-waiting', activeRelease, waitingRelease, error: '' });
  } else if (active && navigator.serviceWorker.controller) {
    emit({ status: 'ready', activeRelease, waitingRelease: null, error: '' });
  } else if (installing) {
    emit({ status: 'installing', activeRelease, waitingRelease: null, error: '' });
  } else if (active) {
    emit({ status: 'ready', activeRelease, waitingRelease: null, error: '' });
  } else {
    emit({ status: 'unregistered', activeRelease: null, waitingRelease: null, error: '' });
  }
}

export function activateWaitingUpdate(onActivated?: () => void): boolean {
  const waiting = activeRegistration?.waiting;
  if (!waiting) return false;
  if (onActivated) {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      navigator.serviceWorker.removeEventListener('controllerchange', finish);
      onActivated();
    };
    navigator.serviceWorker.addEventListener('controllerchange', finish);
    window.setTimeout(finish, 1500);
  }
  waiting.postMessage({ type: 'SKIP_WAITING' });
  return true;
}

export function checkForShellUpdate(): void {
  void activeRegistration?.update().catch(() => undefined);
}

export function initServiceWorker(baseUrl: string, isProd: boolean): void {
  if (!('serviceWorker' in navigator)) {
    emit({ status: 'unsupported', activeRelease: null, waitingRelease: null, error: 'Service workers are unavailable in this browser context.' });
    return;
  }
  if (!isProd) {
    emit({ status: 'unregistered', activeRelease: null, waitingRelease: null, error: '' });
    return;
  }

  const startRegistration = () => {
    void navigator.serviceWorker
      .register(`${baseUrl}sw.js`, { updateViaCache: 'none' })
      .then(registration => {
        void syncRegistrationState(registration);
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          if (!worker) return;
          let reachedInstalled = false;
          emit({ status: registration.active ? snapshot.status : 'installing', error: '' });
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' || worker.state === 'activating' || worker.state === 'activated') {
              reachedInstalled = true;
            }
            if (worker.state === 'redundant' && !reachedInstalled) {
              void queryWorkerRelease(registration.active ?? navigator.serviceWorker.controller).then(activeRelease => {
                emit({
                  status: 'failed',
                  activeRelease,
                  waitingRelease: null,
                  error: 'Offline application update failed during asset installation. Your previous shell and workspace data remain intact.',
                });
              });
              return;
            }
            void syncRegistrationState(registration);
          });
        });
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          void syncRegistrationState(registration);
        });
      })
      .catch(error => {
        const message = error instanceof Error ? error.message : 'Offline application cache could not be registered.';
        console.warn('Offline application cache could not be registered:', error);
        emit({ status: 'failed', error: message });
      });
  };

  if (document.readyState === 'complete') startRegistration();
  else window.addEventListener('load', startRegistration, { once: true });
}
