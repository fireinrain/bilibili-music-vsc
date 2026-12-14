export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  const unit = units[exponent] ?? 'B';
  return `${trimFixed(value)} ${unit}`;
}

export function trimFixed(value: number): string {
  if (value >= 100) {
    return String(Math.round(value));
  }
  return value.toFixed(1).replace(/\.0$/, '');
}
