import type * as vscode from 'vscode';
import { sanitizeLog } from './logSanitizer';

export class Logger {
  private readonly channel: vscode.OutputChannel;

  constructor(channel: vscode.OutputChannel) {
    this.channel = channel;
  }

  info(message: string): void {
    this.write('info', message);
  }

  warn(message: string): void {
    this.write('warn', message);
  }

  error(message: string, error?: unknown): void {
    const detail = describeError(error);
    this.write('error', detail ? `${message} (${detail})` : message);
  }

  private write(level: string, message: string): void {
    this.channel.appendLine(`[${level}] ${sanitizeLog(message)}`);
  }
}

function describeError(error: unknown): string {
  if (error === undefined) {
    return '';
  }
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  if (typeof error === 'string') {
    return error;
  }
  if (typeof error === 'number' || typeof error === 'boolean') {
    return String(error);
  }
  return 'non-error value';
}
