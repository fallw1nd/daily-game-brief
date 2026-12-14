// One deadline covers both response headers and the complete JSON body.
export const JSON_REQUEST_TIMEOUT_MS = 15_000;

export async function fetchJson(
  url: string,
  signal: AbortSignal | undefined,
  fetcher: typeof fetch,
  // Archives and derived search data can use validators, never an unchecked cached copy.
  cache: "no-store" | "no-cache" = "no-store",
): Promise<unknown> {
  // An explicit null is a valid DOM cancellation reason.
  const callerReason = () => signal?.reason === undefined ? new DOMException("Request aborted", "AbortError") : signal.reason;
  if (signal?.aborted) throw callerReason();
  const controller = new AbortController();
  let interrupt!: (reason: unknown) => void;
  const interrupted = new Promise<never>((_, reject) => { interrupt = reject; });
  const stop = (reason: unknown) => {
    // Settle even if a fetch implementation or body reader ignores abort.
    interrupt(reason);
    controller.abort(reason);
  };
  const onAbort = () => stop(callerReason());
  signal?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => stop(new DOMException("Request timed out. Please try again.", "TimeoutError")), JSON_REQUEST_TIMEOUT_MS);
  try {
    const value = await Promise.race([
      (async () => {
        const response = await fetcher(url, {
          cache,
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        if (controller.signal.aborted) throw controller.signal.reason;
        if (!response.ok) {
          // We never read an error page. Do not let its download outlive the request.
          void response.body?.cancel().catch(() => {});
          throw new Error(`request failed with ${response.status}: ${url}`);
        }
        return response.json();
      })(),
      interrupted,
    ]);
    // A navigation can cancel after the body resolves but before this continuation.
    if (controller.signal.aborted) throw controller.signal.reason;
    return value;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
