/** The part of `fetch` the HTTP adapter uses, so a test can hand in a stub. */
export type FetchFunction = (url: string) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;
