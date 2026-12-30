import workerSource from 'apppath-mini-worker-source';

// The archive belongs to a single picker session. Give the worker a Blob,
// never a path or a URL. Every exit (including startup failure) releases
// both the worker and its script, even on a cancelled or superseded import.
export async function validateMiniFile(file, signal, onProgress) {
  signal?.throwIfAborted();
  const failure = 'The browser could not read this mini map.';
  let worker, cancel, url;
  try {
    try {
      url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
      worker = new Worker(url, { name: 'PGMaps mini map reader' });
    } catch {
      throw new Error(failure);
    }
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new Error(failure));
      cancel = () => reject(signal.reason);
      signal?.addEventListener('abort', cancel, { once: true });
      worker.onerror = (event) => {
        event.preventDefault();
        fail();
      };
      worker.onmessageerror = fail;
      worker.onmessage = ({ data }) => {
        if (data?.result) resolve(data.result);
        else if (data?.error) reject(new Error(data.error));
        else if (data?.progress) {
          try {
            onProgress?.(data.progress);
          } catch (error) {
            reject(error);
          }
        } else fail();
      };
      try {
        worker.postMessage(file.slice());
      } catch {
        fail();
      }
    });
  } finally {
    if (cancel) signal?.removeEventListener('abort', cancel);
    worker?.terminate();
    if (url) URL.revokeObjectURL(url);
  }
}
