/**
 * The part of `fetch` the HTTP adapter uses, so a test can hand in a stub.
 *
 * The signal aborts the request when the adapter gives up on it.
 */
export type FetchFunction = (
  url: string,
  signal?: AbortSignal,
) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;
