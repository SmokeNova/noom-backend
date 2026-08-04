import { describe, expect, it } from 'vitest';
import { isTranscriptAudioUpload } from './bootstrap';

const UUID = '7a3f2c8e-0000-4000-8000-000000000001';

/**
 * The predicate that decides which requests get a 4 MB raw-body parser instead
 * of a 256 KB JSON one.
 *
 * It is worth a test on its own because both ways of getting it wrong are
 * quiet. Too narrow and the audio upload arrives with an empty body — a 400
 * that reads like a client bug. Too broad and any handler a caller labels
 * `audio/*` gets a sixteen-fold body limit on a 512 MB instance.
 */
describe('isTranscriptAudioUpload', () => {
  it('matches the transcript upload', () => {
    expect(isTranscriptAudioUpload('POST', `/videos/${UUID}/transcript`)).toBe(true);
    expect(isTranscriptAudioUpload('POST', `/videos/${UUID.toUpperCase()}/transcript`)).toBe(true);
  });

  it('matches it with a query string attached', () => {
    expect(isTranscriptAudioUpload('POST', `/videos/${UUID}/transcript?retry=1`)).toBe(true);
  });

  /** `GET` and `DELETE` share the path and are ordinary JSON routes. */
  it.each(['GET', 'DELETE', 'PATCH'])('does not match %s on the same path', (method) => {
    expect(isTranscriptAudioUpload(method, `/videos/${UUID}/transcript`)).toBe(false);
  });

  it.each([
    ['a nested path below it', `/videos/${UUID}/transcript/segments`],
    ['a sibling route', `/videos/${UUID}/ai-metadata`],
    ['a non-uuid id', '/videos/not-a-uuid/transcript'],
    ['a path that merely ends the same way', '/anything/transcript'],
    ['the videos collection', '/videos'],
  ])('does not match %s', (_label, url) => {
    expect(isTranscriptAudioUpload('POST', url)).toBe(false);
  });
});
