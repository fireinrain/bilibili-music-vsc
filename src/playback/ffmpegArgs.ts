export interface FfmpegTranscodeOptions {
  bitrateKbps?: number;
  sampleRate?: number;
  /** Output start position in seconds (discards earlier audio). */
  startSeconds?: number;
}

/**
 * Audio-only MP3 transcode from stdin to stdout. `-vn` guarantees the video
 * stream is never processed, and `-map 0:a:0` selects the first audio stream.
 */
export function buildFfmpegTranscodeArgs(options: FfmpegTranscodeOptions = {}): string[] {
  const args = ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0'];
  if (options.startSeconds && options.startSeconds > 0) {
    // Output-side -ss is accurate for non-seekable pipe input.
    args.push('-ss', String(options.startSeconds));
  }
  args.push('-vn', '-map', '0:a:0');
  if (options.bitrateKbps && options.bitrateKbps > 0) {
    args.push('-b:a', `${Math.round(options.bitrateKbps)}k`);
  }
  if (options.sampleRate && options.sampleRate > 0) {
    args.push('-ar', String(Math.round(options.sampleRate)));
  }
  args.push('-f', 'mp3', '-acodec', 'libmp3lame', 'pipe:1');
  return args;
}

const URL_PATTERN = /https?:\/\/\S+/gi;
const HEADER_PATTERN = /(cookie|set-cookie|authorization|proxy-authorization)\s*:\s*[^\r\n]*/gi;
const CREDENTIAL_PATTERN = /\b(SESSDATA|bili_jct|DedeUserID)=([^;\s]+)/gi;

/** Removes URLs and credential-looking values before stderr reaches the log. */
export function sanitizeFfmpegStderr(input: string, maxLength = 4096): string {
  return input
    .replace(URL_PATTERN, '<url>')
    .replace(HEADER_PATTERN, '$1: <redacted>')
    .replace(CREDENTIAL_PATTERN, '$1=<redacted>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, Math.max(0, maxLength));
}
