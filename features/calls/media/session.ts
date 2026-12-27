/**
 * What the call screen needs from a media provider in the browser. The screen knows only this; livekit.ts is the one
 * file that uses LiveKit's browser library, and it is downloaded when someone first joins a call.
 */
export interface MediaPerson {
  /** The participant id from the meeting: a random id, never a name. */
  id: string;
  micOn: boolean;
  cameraOn: boolean;
  /** Which picture can be shown now: it arrives a moment after `cameraOn`, and changes after a reconnection. '' for none. */
  picture: string;
  speaking: boolean;
  quality: 'good' | 'weak' | 'lost';
}
export type Ended =
  | 'lost' // the connection could not be restored
  | 'elsewhere' // the same person joined from another device or tab
  | 'removed'; // the room was closed, or this person was taken out of it
export interface MediaState {
  connection: 'connecting' | 'connected' | 'reconnecting' | 'ended';
  ended?: Ended;
  me: MediaPerson;
  others: MediaPerson[];
  /** False when the browser blocks sound until the member presses something. */
  soundOn: boolean;
}
export interface MediaSession {
  state(): MediaState;
  connect(url: string, token: string): Promise<void>;
  /** Rejects with the browser's own error (see lib/media-problem.ts) when the device cannot be used. */
  setMicrophone(on: boolean): Promise<void>;
  setCamera(on: boolean): Promise<void>;
  /** Front or back camera on phones, the next camera elsewhere. */
  switchCamera(): Promise<void>;
  hasSeveralCameras(): Promise<boolean>;
  startSound(): Promise<void>;
  /** Shows someone's camera in a video element; returns how to stop showing it. */
  show(personId: string, video: HTMLVideoElement): () => void;
  leave(): Promise<void>;
}
export type StartSession = (onChange: () => void) => MediaSession;
