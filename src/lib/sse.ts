type Listener = (chunk: string) => void;

const globalForSse = globalThis as unknown as { __manglarSseListeners?: Set<Listener> };

function getListeners(): Set<Listener> {
  if (!globalForSse.__manglarSseListeners) {
    globalForSse.__manglarSseListeners = new Set<Listener>();
  }
  return globalForSse.__manglarSseListeners;
}

export function subscribeSse(listener: Listener): () => void {
  const set = getListeners();
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

export function broadcastEvento(tipo: string, payload: unknown): void {
  const msg = `event: ${tipo}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const listener of getListeners()) {
    try {
      listener(msg);
    } catch {
      getListeners().delete(listener);
    }
  }
}

export function getSseClientCount(): number {
  return getListeners().size;
}
