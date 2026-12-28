// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.

/** Why the microphone or camera could not be used, in words, with what to do. From the browser's error name only. */
export function mediaProblem(error: unknown, device: 'microphone' | 'camera'): string {
  const name = error && typeof error === 'object' && 'name' in error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return `Your browser is not letting Ceempod use your ${device}. Allow it in the site settings (the icon next to the address), then try again.`;
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return `No ${device} was found. Connect one, then try again.`;
  if (name === 'NotReadableError' || name === 'AbortError') return `Your ${device} is in use by another app or could not start. Close the other app, then try again.`;
  return `Your ${device} could not be used. Check it, then try again.`;
}
