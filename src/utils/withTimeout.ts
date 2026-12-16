/** Rejects if the promise does not settle within ms milliseconds */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(Error(`Timed out after ${ms / 1000}s`)),
      ms,
    );
    promise.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (e) => {
        clearTimeout(timeout);
        reject(e);
      },
    );
  });
}
