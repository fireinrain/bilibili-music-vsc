import { trimFixed } from '../../shared/bytes';

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return '--:--';
  }
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function formatCount(value: number): string {
  if (!Number.isFinite(value) || value < 0) {
    return '0';
  }
  if (value >= 100_000_000) {
    return `${trimFixed(value / 100_000_000)}亿`;
  }
  if (value >= 10_000) {
    return `${trimFixed(value / 10_000)}万`;
  }
  return String(Math.floor(value));
}

export { formatBytes } from '../../shared/bytes';

/** Parses "mm:ss" or "h:mm:ss". Returns null for unknown or malformed values. */
export function parseClockDuration(value: string | null | undefined): number | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed === '--:--') {
    return null;
  }
  const parts = trimmed.split(':').map((part) => Number.parseInt(part, 10));
  if (parts.length < 2 || parts.length > 3) {
    return null;
  }
  if (parts.some((part) => !Number.isFinite(part) || part < 0)) {
    return null;
  }
  if (parts.length === 2) {
    return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
  }
  return (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0);
}

/** Shortens text for status bars and compact labels. */
export function truncateText(value: string, maxLength: number, ellipsis = '…'): string {
  const limit = Math.max(0, Math.floor(maxLength));
  if (value.length <= limit) {
    return value;
  }
  if (limit <= ellipsis.length) {
    return ellipsis.slice(0, limit);
  }
  return `${value.slice(0, limit - ellipsis.length)}${ellipsis}`;
}
