import { toString } from 'qrcode';

/** Renders text as an inline SVG string for the webview (sent as a data URL). */
export function renderQrSvg(text: string, size = 240): Promise<string> {
  return toString(text, {
    type: 'svg',
    margin: 1,
    width: size,
    errorCorrectionLevel: 'M',
  });
}
