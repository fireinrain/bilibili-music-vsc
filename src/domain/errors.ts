export type PlayerErrorCode =
  | 'INVALID_INPUT'
  | 'UNSUPPORTED_URL'
  | 'VIDEO_NOT_FOUND'
  | 'VIDEO_UNAVAILABLE'
  | 'ACCESS_DENIED'
  | 'LOGIN_REQUIRED'
  | 'API_NOT_ALLOWED'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'STREAM_EXPIRED'
  | 'AUDIO_TRACK_NOT_FOUND'
  | 'UNSUPPORTED_AUDIO_FORMAT'
  | 'FFMPEG_NOT_FOUND'
  | 'FFMPEG_START_FAILED'
  | 'FFMPEG_TRANSCODE_FAILED'
  | 'GATEWAY_ERROR'
  | 'PLAYBACK_ABORTED'
  | 'UNKNOWN';

export interface PlayerErrorOptions {
  cause?: unknown;
}

export class PlayerError extends Error {
  readonly code: PlayerErrorCode;

  constructor(code: PlayerErrorCode, message: string, options?: PlayerErrorOptions) {
    super(message, options);
    this.name = 'PlayerError';
    this.code = code;
  }
}

export function isPlayerError(value: unknown): value is PlayerError {
  return value instanceof PlayerError;
}

export function toPlayerError(value: unknown, fallbackCode: PlayerErrorCode = 'UNKNOWN'): PlayerError {
  if (isPlayerError(value)) {
    return value;
  }
  const message = value instanceof Error ? value.message : String(value);
  return new PlayerError(fallbackCode, message, { cause: value });
}
