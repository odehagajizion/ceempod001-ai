import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';
import type { CallsConfig } from './config';
import type { CallProvider } from './provider';

/** LiveKit (hosted or self-hosted: the same API). The only server file that uses its SDK. */
export const TOKEN_SECONDS = 120;
const REQUEST_SECONDS = 5;

export function livekitProvider(config: CallsConfig): CallProvider {
  const rooms = new RoomServiceClient(config.apiUrl, config.key, config.secret, { requestTimeout: REQUEST_SECONDS });
  /** "Not found" is success: the person or the room is already gone. */
  const gone = async (work: Promise<unknown>) => {
    try {
      await work;
    } catch (e) {
      if (!(e && typeof e === 'object' && 'status' in e && e.status === 404)) throw e;
    }
  };
  return {
    url: config.url,
    async openRoom(room, people) {
      await rooms.createRoom({ name: room, maxParticipants: people, emptyTimeout: 60, departureTimeout: 60 });
    },
    joinToken(room, person) {
      const token = new AccessToken(config.key, config.secret, { identity: person, ttl: TOKEN_SECONDS });
      token.addGrant({
        roomJoin: true,
        room,
        canSubscribe: true,
        canPublish: true,
        canPublishSources: [TrackSource.MICROPHONE, TrackSource.CAMERA],
        canPublishData: false,
        canUpdateOwnMetadata: false,
      });
      return token.toJwt();
    },
    removePerson: (room, person) => gone(rooms.removeParticipant(room, person)),
    closeRoom: (room) => gone(rooms.deleteRoom(room)),
  };
}
