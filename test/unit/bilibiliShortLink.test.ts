import { describe, expect, it } from 'vitest';
import { expandBilibiliShortLink } from '../../src/providers/bilibili/bilibiliShortLink';
import type { FetchLike } from '../../src/providers/bilibili/bilibiliHttpClient';

function redirect(location: string): Response {
  return new Response(null, { status: 302, headers: { location } });
}

function fetchSequence(responses: Response[]): FetchLike {
  return () => {
    const next = responses.shift();
    return next ? Promise.resolve(next) : Promise.reject(new Error('no response'));
  };
}

describe('expandBilibiliShortLink', () => {
  it('follows redirects to a video URL', async () => {
    const fetchImpl = fetchSequence([
      redirect('https://www.bilibili.com/video/BV1xx411c7mD'),
    ]);
    await expect(expandBilibiliShortLink('https://b23.tv/abc', fetchImpl)).resolves.toBe(
      'https://www.bilibili.com/video/BV1xx411c7mD',
    );
  });

  it('handles a relative redirect before the final hop', async () => {
    const fetchImpl = fetchSequence([
      redirect('/go'),
      redirect('https://www.bilibili.com/video/BV1xx411c7mD'),
    ]);
    await expect(expandBilibiliShortLink('https://b23.tv/abc', fetchImpl)).resolves.toBe(
      'https://www.bilibili.com/video/BV1xx411c7mD',
    );
  });

  it('rejects non-bilibili redirect targets', async () => {
    const fetchImpl = fetchSequence([redirect('https://evil.com/video/BV1xx411c7mD')]);
    await expect(expandBilibiliShortLink('https://b23.tv/abc', fetchImpl)).rejects.toMatchObject({
      code: 'UNSUPPORTED_URL',
    });
  });

  it('rejects non-https input and redirects', async () => {
    const fetchImpl = fetchSequence([redirect('http://www.bilibili.com/video/BV1')]);
    await expect(expandBilibiliShortLink('http://b23.tv/abc', fetchImpl)).rejects.toMatchObject({
      code: 'UNSUPPORTED_URL',
    });
    await expect(
      expandBilibiliShortLink('https://b23.tv/abc', fetchSequence([redirect('http://www.bilibili.com/video/BV1')])),
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_URL' });
  });

  it('stops after too many redirects', async () => {
    const fetchImpl = fetchSequence([
      redirect('https://b23.tv/a'),
      redirect('https://b23.tv/b'),
      redirect('https://b23.tv/c'),
      redirect('https://b23.tv/d'),
      redirect('https://b23.tv/e'),
    ]);
    await expect(expandBilibiliShortLink('https://b23.tv/abc', fetchImpl)).rejects.toMatchObject({
      code: 'UNSUPPORTED_URL',
    });
  });

  it('rejects a b23.tv response without redirect', async () => {
    const fetchImpl = fetchSequence([new Response('ok', { status: 200 })]);
    await expect(expandBilibiliShortLink('https://b23.tv/abc', fetchImpl)).rejects.toMatchObject({
      code: 'UNSUPPORTED_URL',
    });
  });

  it('maps upstream failures', async () => {
    const fetchImpl = fetchSequence([new Response('nope', { status: 503 })]);
    await expect(expandBilibiliShortLink('https://b23.tv/abc', fetchImpl)).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });
});
