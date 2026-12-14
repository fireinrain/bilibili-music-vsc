import type { CommentItem, CommentPage } from '../../domain/models';
import {
  asArray,
  asRecord,
  normalizeHttpUrl,
  readBoolean,
  readInt,
  readString,
} from './bilibiliSchemas';

const MAX_CONTENT_LENGTH = 2000;

export function mapCommentItem(value: unknown): CommentItem | null {
  const record = asRecord(value);
  if (!record) {
    return null;
  }

  // rpids exceed Number.MAX_SAFE_INTEGER; the string form is required for pagination.
  const rpid =
    readString(record, 'rpid_str') ??
    (readInt(record, 'rpid') !== undefined ? String(readInt(record, 'rpid')) : undefined);
  const member = asRecord(record.member);
  const content = asRecord(record.content);
  const message = content ? readString(content, 'message') : undefined;
  if (!rpid || !message) {
    return null;
  }

  const item: CommentItem = {
    rpid,
    author: (member ? readString(member, 'uname') : undefined) ?? '匿名用户',
    content: message.slice(0, MAX_CONTENT_LENGTH),
    likeCount: readInt(record, 'like') ?? 0,
    replyCount: readInt(record, 'rcount') ?? 0,
    createdAt: readInt(record, 'ctime') ?? 0,
  };
  const avatar = member ? normalizeHttpUrl(readString(member, 'avatar')) : undefined;
  if (avatar) {
    item.avatarUrl = avatar;
  }
  return item;
}

function mapItems(values: unknown[]): CommentItem[] {
  return values
    .map(mapCommentItem)
    .filter((item): item is CommentItem => item !== null);
}

/** `/x/v2/reply/wbi/main` */
export function mapMainComments(data: unknown): CommentPage {
  const record = asRecord(data);
  const replies = record ? asArray(record.replies) : [];
  const cursor = record ? asRecord(record.cursor) : null;

  const page: CommentPage = {
    items: mapItems(replies),
    hasMore: cursor ? !(readBoolean(cursor, 'is_end') ?? true) : false,
  };
  const next = cursor ? readInt(cursor, 'next') : undefined;
  if (next !== undefined && next > 0) {
    page.cursor = String(next);
  }
  const total = cursor ? readInt(cursor, 'all_count') : undefined;
  if (total !== undefined && total >= 0) {
    page.total = total;
  }
  return page;
}

/** `/x/v2/reply/reply` */
export function mapReplies(data: unknown, page: number): CommentPage {
  const record = asRecord(data);
  const replies = record ? asArray(record.replies) : [];
  const pageInfo = record ? asRecord(record.page) : null;
  const count = pageInfo ? readInt(pageInfo, 'count') : undefined;
  const size = pageInfo ? readInt(pageInfo, 'size') : undefined;

  const result: CommentPage = {
    items: mapItems(replies),
    hasMore:
      count !== undefined && size !== undefined
        ? page * size < count
        : replies.length > 0,
  };
  if (count !== undefined) {
    result.total = count;
  }
  return result;
}
