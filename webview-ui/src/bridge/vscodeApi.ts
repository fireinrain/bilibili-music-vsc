import {
  parseHostMessage,
  type HostToWebviewMessage,
  type WebviewToHostMessage,
} from '../../../shared/protocol';

let cachedApi: VsCodeApi | null | undefined;

function getApi(): VsCodeApi | null {
  if (cachedApi !== undefined) {
    return cachedApi;
  }
  cachedApi = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;
  return cachedApi;
}

export function postToHost(message: WebviewToHostMessage): void {
  getApi()?.postMessage(message);
}

export function onHostMessage(listener: (message: HostToWebviewMessage) => void): () => void {
  const handler = (event: MessageEvent): void => {
    const parsed = parseHostMessage(event.data);
    if (parsed) {
      listener(parsed);
    }
  };
  window.addEventListener('message', handler);
  return () => {
    window.removeEventListener('message', handler);
  };
}

/** Lets tests inject a fake API. */
export function setVsCodeApiForTesting(api: VsCodeApi | null): void {
  cachedApi = api;
}
