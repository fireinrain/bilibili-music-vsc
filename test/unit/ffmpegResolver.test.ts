import { describe, expect, it } from 'vitest';
import { findFfmpeg } from '../../src/playback/ffmpegResolver';

const existing = (paths: string[]) => (candidate: string) => paths.includes(candidate);

describe('findFfmpeg', () => {
  it('prefers an explicit configured path', () => {
    const result = findFfmpeg({
      configuredPath: '/opt/ffmpeg',
      pathValue: '/usr/bin',
      exists: existing(['/opt/ffmpeg', '/usr/bin/ffmpeg']),
    });
    expect(result).toEqual({ path: '/opt/ffmpeg', source: 'configured' });
  });

  it('does not fall through when the configured path is wrong', () => {
    const result = findFfmpeg({
      configuredPath: '/opt/missing',
      pathValue: '/usr/bin',
      exists: existing(['/usr/bin/ffmpeg']),
    });
    expect(result).toBeNull();
  });

  it('searches PATH in order and skips empty entries', () => {
    const result = findFfmpeg({
      pathValue: ':/usr/bin::/snap/bin',
      pathSeparator: ':',
      platform: 'linux',
      exists: existing(['/usr/bin/ffmpeg', '/snap/bin/ffmpeg']),
    });
    expect(result).toEqual({ path: '/usr/bin/ffmpeg', source: 'path' });
  });

  it('tries ffmpeg.exe first on Windows', () => {
    const result = findFfmpeg({
      pathValue: 'C:\\tools',
      pathSeparator: ';',
      platform: 'win32',
      exists: existing(['C:\\tools\\ffmpeg.exe']),
    });
    expect(result?.path).toBe('C:\\tools\\ffmpeg.exe');
  });

  it('falls back to a managed binary', () => {
    const result = findFfmpeg({
      pathValue: '/usr/bin',
      managedPath: '/home/user/.vscode/ffmpeg',
      exists: existing(['/home/user/.vscode/ffmpeg']),
    });
    expect(result).toEqual({ path: '/home/user/.vscode/ffmpeg', source: 'managed' });
  });

  it('returns null when nothing is available', () => {
    expect(findFfmpeg({ pathValue: '/usr/bin', exists: () => false })).toBeNull();
  });
});
