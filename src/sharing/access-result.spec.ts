import { describe, expect, it } from 'vitest';
import { TEST_USER, videoRow } from '../../test/fixtures';
import { resolveAccess } from './access-result';

describe('resolveAccess', () => {
  it('lets an anonymous viewer open a link video', () => {
    expect(resolveAccess(videoRow(), null)).toEqual({
      allowed: true,
      role: 'viewer',
    });
  });

  it('lets the owner open a private video', () => {
    expect(resolveAccess(videoRow({ visibility: 'private' }), TEST_USER)).toEqual({
      allowed: true,
      role: 'owner',
    });
  });

  it('hides a private video from everybody else', () => {
    expect(resolveAccess(videoRow({ visibility: 'private' }), null)).toEqual({
      allowed: false,
      reason: 'not_found',
    });
  });

  it.each(['draft', 'uploading', 'processing', 'failed', 'deleted'] as const)(
    'hides a %s video because it has no playable object',
    (status) => {
      const row = videoRow({ status, deletedAt: status === 'deleted' ? new Date() : null });
      expect(resolveAccess(row, null)).toEqual({
        allowed: false,
        reason: 'not_found',
      });
    },
  );
});
