import 'server-only';
import { livekitProvider } from './livekit';
import { callsConfig } from './config';

/**
 * What Ceempod needs from a call provider on the server. Changing provider means a new file next to livekit.ts, a new
 * features/calls/media/ session, and nothing else. The provider is given random ids only: no name, address or account.
 */
export interface CallProvider {
  /** The address a member's browser connects to. */
  url: string;
  /** Makes the room if it is not there, with a limit on how many can be in it. */
  openRoom(room: string, people: number): Promise<void>;
  /** A token for ONE person and ONE room, usable for two minutes to connect. It cannot administer, record or send data. */
  joinToken(room: string, person: string): Promise<string>;
  /** Puts someone out of a room at once. Fine if they are not in it. */
  removePerson(room: string, person: string): Promise<void>;
  /** Closes a room for everyone. Fine if it is not there. */
  closeRoom(room: string): Promise<void>;
}

/** The configured provider, or null: calls are off. */
export function callProvider(): CallProvider | null {
  const config = callsConfig();
  return config ? livekitProvider(config) : null;
}
