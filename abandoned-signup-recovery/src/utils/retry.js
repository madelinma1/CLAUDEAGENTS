// Small, dependency-free retry helper for transient failures (network blips,
// provider 5xx / rate limits). Used by the email service and anywhere else a
// bounded exponential backoff is appropriate.

/**
 * @template T
 * @param {() => Promise<T>} fn  The operation to attempt.
 * @param {object} [options]
 * @param {number} [options.retries=3]  Max additional attempts after the first.
 * @param {number} [options.baseDelayMs=250]  Initial backoff delay.
 * @param {number} [options.maxDelayMs=5000]  Cap on backoff delay.
 * @param {(error: unknown) => boolean} [options.shouldRetry]  Predicate to
 *   decide whether a given error is retryable. Defaults to always retry.
 * @param {(info: { attempt: number, error: unknown, delayMs: number }) => void} [options.onRetry]
 * @returns {Promise<T>}
 */
export async function withRetry(fn, options = {}) {
  const {
    retries = 3,
    baseDelayMs = 250,
    maxDelayMs = 5000,
    shouldRetry = () => true,
    onRetry,
  } = options;

  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      if (attempt > retries || !shouldRetry(error)) {
        throw error;
      }
      const delayMs = Math.min(baseDelayMs * 2 ** (attempt - 1), maxDelayMs);
      onRetry?.({ attempt, error, delayMs });
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

export default withRetry;
