const URL_PATTERN = /https?:\/\/\S+/gi;
const CREDENTIAL_PATTERN = /\b(SESSDATA|bili_jct|DedeUserID|access_token|refresh_token)=([^;\s&]+)/gi;
const AUTH_PATTERN = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi;
const HEADER_PATTERN = /\b(cookie|set-cookie|authorization|proxy-authorization)\s*:\s*[^\r\n]+/gi;

/** Removes URLs, headers and credential-looking values from log text. */
export function sanitizeLog(input: string, maxLength = 2000): string {
  return input
    .replace(HEADER_PATTERN, '<header>')
    .replace(CREDENTIAL_PATTERN, '<credential>')
    .replace(AUTH_PATTERN, '<auth>')
    .replace(URL_PATTERN, '<url>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, Math.max(0, maxLength));
}
