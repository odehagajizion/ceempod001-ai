/**
 * Call provider settings (communication upgrade). Read on the server, at run time, from fixed names:
 *
 *   LIVEKIT_URL         the project's address: wss://…  (ws:// is accepted only for this machine)
 *   LIVEKIT_API_KEY     the key's name
 *   LIVEKIT_API_SECRET  signs the short-lived join tokens. Never sent to the browser.
 *   VOICE_NOTES         "on" lets members send voice notes (no provider needed)
 *
 * Calls and meetings exist only when all three LIVEKIT values are present and valid; otherwise nothing about them is
 * shown and their addresses answer 404 (fail closed). Pure except for the two readers at the end.
 */
export interface CallsConfig {
  /** Given to a member's browser with their token. */
  url: string;
  /** The provider's server API, called by this server only. */
  apiUrl: string;
  key: string;
  secret: string;
}

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function parseCallsConfig(url?: string, key?: string, secret?: string): CallsConfig | null {
  if (!url || !key || !secret) return null;
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(key) || !/^\S{32,200}$/.test(secret)) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.username || u.password || u.search || u.hash || u.pathname !== '/') return null;
  if (u.protocol === 'ws:' ? !LOOPBACK.has(u.hostname) : u.protocol !== 'wss:') return null;
  const api = `${u.protocol === 'ws:' ? 'http' : 'https'}://${u.host}`;
  return { url: `${u.protocol}//${u.host}`, apiUrl: api, key, secret };
}

/**
 * Addresses the browser may connect to for calls (Content-Security-Policy connect-src). The hosted service moves people
 * to the nearest region on another name of its own, so there the whole of livekit.cloud is allowed; otherwise one host.
 */
export function callSources(config: CallsConfig | null): string[] {
  if (!config) return [];
  return new URL(config.url).hostname.endsWith('.livekit.cloud')
    ? ['https://*.livekit.cloud', 'wss://*.livekit.cloud']
    : [config.apiUrl, config.url];
}

export const callsConfig = () =>
  parseCallsConfig(process.env.LIVEKIT_URL, process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET);
export const voiceNotesOn = () => process.env.VOICE_NOTES === 'on';
