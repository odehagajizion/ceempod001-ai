// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.

/**
 * The ONE place where the app's code makes a web request, in the browser, and only to this site's own /api/ addresses
 * (tests/unit/database-boundary.test.ts). Everything else goes through pages and server actions. Any other address,
 * including one that only looks like ours ("/api/..//evil"), is refused before anything is sent.
 */
export function ownAddress(path: string): string {
  if (!/^\/api\/[a-z0-9/-]+(\?[a-z0-9=&,-]*)?$/i.test(path) || path.includes('//')) throw new TypeError('not an address of this site');
  return path;
}

/** A request with the member's session cookie. It never follows a redirect: our own addresses do not send any. */
export const ownRequest = (path: string, init: RequestInit = {}) =>
  fetch(ownAddress(path), { cache: 'no-store', credentials: 'same-origin', redirect: 'error', ...init });

/** An upload that reports how much has been sent, which fetch cannot do. The caller sets the handlers, then sends. */
export function ownUpload(path: string, contentType: string): XMLHttpRequest {
  const x = new XMLHttpRequest();
  x.open('POST', ownAddress(path));
  x.setRequestHeader('content-type', contentType);
  return x;
}
