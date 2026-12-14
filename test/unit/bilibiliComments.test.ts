import { describe, expect, it } from 'vitest';
import { mapCommentItem, mapMainComments, mapReplies } from '../../src/providers/bilibili/bilibiliComments';

function reply(overrides: Record<string, unknown> = {}) {
  return {
    rpid: 123,
    rpid_str: '1234567890123456789',
    member: { uname: 'Alice', avatar: 'http://i0.hdslb.com/avatar.jpg' },
    content: { message: 'hello world' },
    like: 7,
    rcount: 2,
    ctime: 1700000000,
    ...overrides,
  };
}

describe('comment mappers', () => {
  it('prefers rpid_str and normalizes fields', () => {
    expect(mapCommentItem(reply())).toEqual({
      rpid: '1234567890123456789',
      author: 'Alice',
      avatarUrl: 'https://i0.hdslb.com/avatar.jpg',
      content: 'hello world',
      likeCount: 7,
      replyCount: 2,
      createdAt: 1700000000,
    });
  });

  it('falls back to the numeric rpid and defaults', () => {
    const item = mapCommentItem({ rpid: 42, content: { message: 'x' } });
    expect(item).toMatchObject({
      rpid: '42',
      author: '匿名用户',
      likeCount: 0,
      replyCount: 0,
    });
  });

  it('rejects entries without an id or content', () => {
    expect(mapCommentItem(null)).toBeNull();
    expect(mapCommentItem({ content: { message: 'x' } })).toBeNull();
    expect(mapCommentItem({ rpid: 1 })).toBeNull();
  });

  it('caps very long content', () => {
    const item = mapCommentItem(reply({ content: { message: 'a'.repeat(3000) } }));
    expect(item?.content.length).toBe(2000);
  });

  it('maps the main cursor page', () => {
    const page = mapMainComments({
      replies: [reply(), { rpid: 0 }, reply({ rpid_str: '999' })],
      cursor: { is_end: false, next: 5, all_count: 120 },
    });
    expect(page.items.map((item) => item.rpid)).toEqual(['1234567890123456789', '999']);
    expect(page.cursor).toBe('5');
    expect(page.hasMore).toBe(true);
    expect(page.total).toBe(120);
  });

  it('treats a missing cursor as the end', () => {
    expect(mapMainComments({ replies: [reply()] }).hasMore).toBe(false);
    expect(mapMainComments(null)).toEqual({ items: [], hasMore: false });
  });

  it('maps sub-reply pages', () => {
    const first = mapReplies({ replies: [reply()], page: { count: 45, size: 20 } }, 1);
    expect(first.items).toHaveLength(1);
    expect(first.hasMore).toBe(true);
    expect(first.total).toBe(45);

    const last = mapReplies({ replies: [reply()], page: { count: 21, size: 20 } }, 2);
    expect(last.hasMore).toBe(false);
  });
});
