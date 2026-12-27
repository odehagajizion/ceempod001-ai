import {
  ConnectionQuality, ConnectionState, DisconnectReason, LocalVideoTrack, Room, RoomEvent, Track, VideoPresets, setLogLevel,
  type Participant,
} from 'livekit-client';
import type { Ended, MediaPerson, MediaSession, StartSession } from './session';

setLogLevel('silent');

const REMOVED = new Set([DisconnectReason.PARTICIPANT_REMOVED, DisconnectReason.ROOM_DELETED, DisconnectReason.ROOM_CLOSED]);

export const startLivekit: StartSession = (onChange) => {
  const room = new Room({
    adaptiveStream: true, // smaller pictures for small tiles, none for hidden ones
    dynacast: true, // stops sending sizes nobody is watching
    audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    videoCaptureDefaults: { resolution: VideoPresets.h540.resolution, facingMode: 'user' },
    disconnectOnPageLeave: true,
  });
  let ended: Ended | undefined;
  let leaving = false;
  const speakers = document.createElement('div');
  speakers.hidden = true;
  document.body.append(speakers);

  const person = (p: Participant): MediaPerson => ({
    id: p.identity,
    micOn: p.isMicrophoneEnabled,
    cameraOn: p.isCameraEnabled,
    picture: p.getTrackPublication(Track.Source.Camera)?.track?.mediaStreamID ?? '',
    speaking: p.isSpeaking,
    quality: p.connectionQuality === ConnectionQuality.Lost ? 'lost' : p.connectionQuality === ConnectionQuality.Poor ? 'weak' : 'good',
  });
  const find = (id: string): Participant | undefined =>
    id === room.localParticipant.identity ? room.localParticipant : room.remoteParticipants.get(id);

  room
    .on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind === Track.Kind.Audio) {
        // After a reconnection the library lets go of old elements without a word; clear them away.
        for (const el of speakers.querySelectorAll('audio')) if (!el.srcObject) el.remove();
        speakers.append(track.attach());
      }
      onChange();
    })
    .on(RoomEvent.TrackUnsubscribed, (track) => {
      track.detach().forEach((el) => { if (el instanceof HTMLAudioElement) el.remove(); });
      onChange();
    })
    .on(RoomEvent.Disconnected, (reason) => {
      ended = reason === DisconnectReason.DUPLICATE_IDENTITY ? 'elsewhere' : reason !== undefined && REMOVED.has(reason) ? 'removed' : 'lost';
      speakers.remove();
      if (!leaving) onChange();
    });
  for (const e of [RoomEvent.ConnectionStateChanged, RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.TrackMuted,
    RoomEvent.TrackUnmuted, RoomEvent.LocalTrackPublished, RoomEvent.LocalTrackUnpublished, RoomEvent.ActiveSpeakersChanged,
    RoomEvent.ConnectionQualityChanged, RoomEvent.AudioPlaybackStatusChanged] as const) room.on(e, () => { if (!leaving) onChange(); });

  const session: MediaSession = {
    state: () => ({
      connection: ended ? 'ended'
        : room.state === ConnectionState.Connected ? 'connected'
        : room.state === ConnectionState.Reconnecting || room.state === ConnectionState.SignalReconnecting ? 'reconnecting' : 'connecting',
      ended,
      me: person(room.localParticipant),
      others: [...room.remoteParticipants.values()].map(person),
      soundOn: room.canPlaybackAudio,
    }),
    connect: (url, token) => room.connect(url, token),
    async setMicrophone(on) { await room.localParticipant.setMicrophoneEnabled(on); onChange(); },
    async setCamera(on) { await room.localParticipant.setCameraEnabled(on); onChange(); },
    async switchCamera() {
      const track = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
      if (!(track instanceof LocalVideoTrack)) return;
      const now = track.mediaStreamTrack.getSettings();
      if (now.facingMode) await track.restartTrack({ facingMode: now.facingMode === 'user' ? 'environment' : 'user' });
      else {
        const cameras = await Room.getLocalDevices('videoinput', false);
        const next = cameras[(cameras.findIndex((c) => c.deviceId === now.deviceId) + 1) % cameras.length];
        if (next) await room.switchActiveDevice('videoinput', next.deviceId);
      }
      onChange();
    },
    hasSeveralCameras: async () => (await Room.getLocalDevices('videoinput', false)).length > 1,
    startSound: () => room.startAudio(),
    show(id, video) {
      const track = find(id)?.getTrackPublication(Track.Source.Camera)?.track;
      track?.attach(video);
      return () => { track?.detach(video); };
    },
    async leave() {
      leaving = true;
      await room.disconnect(true);
      speakers.remove();
    },
  };
  return session;
};
