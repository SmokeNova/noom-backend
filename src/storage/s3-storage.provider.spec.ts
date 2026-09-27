import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectVersionsCommand,
} from '@aws-sdk/client-s3';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { S3StorageProvider, type S3StorageOptions } from './s3-storage.provider';
import { PART_SIZE } from './storage.constants';

// Presigning would otherwise hit the credential chain and produce unstable URLs.
// The fake echoes the command name and part number so tests can assert on both.
vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn(
    (
      _client: unknown,
      command: {
        constructor: { name: string };
        input: {
          PartNumber?: number;
          ContentLength?: number;
          ResponseContentDisposition?: string;
        };
      },
      options?: { signableHeaders?: Set<string> },
    ) =>
      Promise.resolve(
        `https://signed.test/${command.constructor.name}` +
          `?part=${command.input.PartNumber ?? 0}` +
          `&len=${command.input.ContentLength ?? ''}` +
          `&signed=${[...(options?.signableHeaders ?? [])].join('+')}` +
          `&cd=${command.input.ResponseContentDisposition ?? ''}`,
      ),
  ),
}));

const OPTIONS: S3StorageOptions = {
  provider: 'b2',
  endpoint: 'https://s3.us-west-004.backblazeb2.com',
  region: 'us-west-004',
  accessKeyId: 'key-id',
  secretAccessKey: 'key-secret',
  bucket: 'noom-media',
  forcePathStyle: false,
};

function build(sendImpl: (command: unknown) => Promise<unknown>) {
  const provider = new S3StorageProvider(OPTIONS);
  const send = vi.fn(sendImpl);
  // Replace the transport, keep the command construction under test.
  Reflect.set(provider, 'client', { send });
  return { provider, send };
}

const notFound = () => {
  const error = new Error('Not Found');
  error.name = 'NotFound';
  return Promise.reject(error);
};

describe('S3StorageProvider', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reports the configured provider name', () => {
    expect(new S3StorageProvider(OPTIONS).name).toBe('b2');
  });

  describe('ping', () => {
    it('heads the bucket rather than an object', async () => {
      const { provider, send } = build(() => Promise.resolve({}));

      await expect(provider.ping()).resolves.toBeUndefined();

      const command = send.mock.calls[0][0];
      expect(command).toBeInstanceOf(HeadBucketCommand);
      expect((command as HeadBucketCommand).input).toEqual({ Bucket: 'noom-media' });
    });

    /**
     * The bug this method exists to fix: `head()` swallows 404 into `null`, so
     * a health probe built on it called a nonexistent bucket healthy. `ping`
     * must let the failure through.
     */
    it('rejects when the bucket is missing instead of resolving null', async () => {
      const { provider } = build(notFound);

      await expect(provider.ping()).rejects.toThrow(/Not Found/);
    });

    it('rejects when the key is not authorised for the bucket', async () => {
      const { provider } = build(() => {
        const error = new Error('Forbidden');
        error.name = 'AccessDenied';
        return Promise.reject(error);
      });

      await expect(provider.ping()).rejects.toThrow(/Forbidden/);
    });
  });

  it('sets checksums to WHEN_REQUIRED, which Backblaze B2 needs', async () => {
    // Without this the SDK adds x-amz-checksum-crc32 and B2 rejects UploadPart
    // with an opaque 400. Assert on the resolved client config so an SDK upgrade
    // flipping the default cannot silently break uploads. The SDK stores these
    // as provider functions, hence the call.
    const provider = new S3StorageProvider(OPTIONS);
    const client = Reflect.get(provider, 'client') as {
      config: {
        requestChecksumCalculation: () => Promise<string>;
        responseChecksumValidation: () => Promise<string>;
      };
    };

    await expect(client.config.requestChecksumCalculation()).resolves.toBe('WHEN_REQUIRED');
    await expect(client.config.responseChecksumValidation()).resolves.toBe('WHEN_REQUIRED');
  });

  it('points at the configured endpoint and bucket', async () => {
    const provider = new S3StorageProvider(OPTIONS);
    const client = Reflect.get(provider, 'client') as {
      config: { region: () => Promise<string> };
    };

    await expect(client.config.region()).resolves.toBe('us-west-004');
    expect(Reflect.get(provider, 'bucket')).toBe('noom-media');
  });

  describe('createMultipart', () => {
    it('returns the upload id', async () => {
      const { provider, send } = build(() => Promise.resolve({ UploadId: 'upload-1' }));

      await expect(provider.createMultipart('videos/v1/source.mp4', 'video/mp4')).resolves.toEqual({
        uploadId: 'upload-1',
      });
      expect(send.mock.calls[0][0]).toBeInstanceOf(CreateMultipartUploadCommand);
    });

    it('throws rather than returning an empty id', async () => {
      const { provider } = build(() => Promise.resolve({}));
      await expect(provider.createMultipart('k', 'video/mp4')).rejects.toThrow(/no UploadId/);
    });
  });

  describe('signPartUrls', () => {
    it('mints exactly one url per requested part number', async () => {
      const { provider } = build(() => Promise.resolve({}));
      const urls = await provider.signPartUrls('k', 'upload-1', [
        { partNumber: 1, contentLength: PART_SIZE },
        { partNumber: 2, contentLength: PART_SIZE },
        { partNumber: 3, contentLength: 1024 },
      ]);

      expect(urls).toHaveLength(3);
      expect(urls.map((u) => u.partNumber)).toEqual([1, 2, 3]);
      expect(urls[0].url).toContain('UploadPartCommand');
    });

    it('mints nothing for an empty request', async () => {
      const { provider } = build(() => Promise.resolve({}));
      await expect(provider.signPartUrls('k', 'upload-1', [])).resolves.toEqual([]);
    });

    /**
     * The §2.6.3 spike, pinned as a test. Verified against live Backblaze B2 on
     * 2026-08-03: with `content-length` in the signature, a body of any other
     * size is refused with `403 SignatureDoesNotMatch` — which is what makes the
     * per-video ceiling exact rather than exact-plus-one-part.
     *
     * Dropping either the `ContentLength` input or the `signableHeaders` entry
     * silently reverts that guarantee: the URL still works, it just accepts a
     * body of any length again. Hence asserting both.
     */
    it('signs the exact part length into the url', async () => {
      const { provider } = build(() => Promise.resolve({}));
      const [part] = await provider.signPartUrls('k', 'upload-1', [
        { partNumber: 1, contentLength: 12_345 },
      ]);

      expect(part.url).toContain('len=12345');
      expect(part.url).toContain('signed=content-length');
    });
  });

  /**
   * The header is the entire reason this method is separate from `signGetUrl`:
   * `<a download>` does nothing cross-origin, so without a signed disposition a
   * "Download" button navigates the viewer to the storage host instead.
   */
  describe('signDownloadUrl', () => {
    it('signs an attachment disposition carrying the filename', async () => {
      const { provider } = build(() => Promise.resolve({}));
      const url = await provider.signDownloadUrl('videos/x/source.mp4', 'Sprint demo.mp4');

      expect(url).toContain('GetObjectCommand');
      expect(url).toContain('cd=attachment; filename="Sprint demo.mp4"');
    });

    /**
     * RFC 6266: the quoted form is ASCII-only, so a non-ASCII name needs the
     * extended parameter as well. Sending only the raw bytes gets the filename
     * mojibaked or dropped depending on the browser.
     */
    it('adds a percent-encoded UTF-8 name beside the ASCII fallback', async () => {
      const { provider } = build(() => Promise.resolve({}));
      const url = await provider.signDownloadUrl('videos/x/source.mp4', '会議.mp4');

      expect(url).toContain(`filename*=UTF-8''${encodeURIComponent('会議.mp4')}`);
      // Every non-ASCII codepoint replaced, so the fallback stays parseable.
      expect(url).toContain('filename="__.mp4"');
    });

    /** `encodeURIComponent` leaves these alone; RFC 5987's `attr-char` does not allow them. */
    it("encodes the !'()* that encodeURIComponent skips", async () => {
      const { provider } = build(() => Promise.resolve({}));
      const url = await provider.signDownloadUrl('videos/x/source.mp4', "it's (a) demo!.mp4");

      expect(url).toContain("filename*=UTF-8''it%27s%20%28a%29%20demo%21.mp4");
    });
  });

  describe('completeMultipart', () => {
    it('sorts parts ascending regardless of what the client sends', async () => {
      // S3 and B2 both reject out-of-order parts, and the client uploads with
      // concurrency, so arrival order is not part order.
      const { provider, send } = build(() => Promise.resolve({}));

      await provider.completeMultipart('k', 'upload-1', [
        { partNumber: 3, etag: '"c"' },
        { partNumber: 1, etag: '"a"' },
        { partNumber: 2, etag: '"b"' },
      ]);

      const command = send.mock.calls[0][0] as CompleteMultipartUploadCommand;
      expect(command.input.MultipartUpload?.Parts?.map((p) => p.PartNumber)).toEqual([1, 2, 3]);
      expect(command.input.MultipartUpload?.Parts?.map((p) => p.ETag)).toEqual([
        '"a"',
        '"b"',
        '"c"',
      ]);
    });

    it('does not mutate the caller array', async () => {
      const { provider } = build(() => Promise.resolve({}));
      const parts = [
        { partNumber: 2, etag: '"b"' },
        { partNumber: 1, etag: '"a"' },
      ];

      await provider.completeMultipart('k', 'upload-1', parts);
      expect(parts[0].partNumber).toBe(2);
    });
  });

  it('aborts a multipart upload', async () => {
    const { provider, send } = build(() => Promise.resolve({}));
    await provider.abortMultipart('k', 'upload-1');
    expect(send.mock.calls[0][0]).toBeInstanceOf(AbortMultipartUploadCommand);
  });

  describe('head', () => {
    it('returns the authoritative size the byte ledger is written from', async () => {
      const { provider, send } = build(() =>
        Promise.resolve({ ContentLength: 98_765, ContentType: 'video/mp4', ETag: '"abc"' }),
      );

      await expect(provider.head('videos/v1/source.mp4')).resolves.toEqual({
        sizeBytes: 98_765,
        contentType: 'video/mp4',
        etag: '"abc"',
      });
      expect(send.mock.calls[0][0]).toBeInstanceOf(HeadObjectCommand);
    });

    it('returns null for a missing key rather than throwing', async () => {
      const { provider } = build(notFound);
      await expect(provider.head('missing')).resolves.toBeNull();
    });

    it('treats a bare 404 as missing, which is how B2 answers', async () => {
      const { provider } = build(() =>
        Promise.reject(Object.assign(new Error('nope'), { $metadata: { httpStatusCode: 404 } })),
      );
      await expect(provider.head('missing')).resolves.toBeNull();
    });

    it('rethrows a real failure instead of pretending the object is absent', async () => {
      // Swallowing a 403 here would let the ledger record a zero-byte object.
      const { provider } = build(() =>
        Promise.reject(
          Object.assign(new Error('cap_exceeded'), { $metadata: { httpStatusCode: 403 } }),
        ),
      );
      await expect(provider.head('k')).rejects.toThrow(/cap_exceeded/);
    });

    it('reports zero when the provider omits ContentLength', async () => {
      const { provider } = build(() => Promise.resolve({}));
      await expect(provider.head('k')).resolves.toMatchObject({ sizeBytes: 0 });
    });
  });

  it('permanently deletes every version and marker for the exact key', async () => {
    let listing = 0;
    const { provider, send } = build((command) => {
      if (command instanceof ListObjectVersionsCommand) {
        listing += 1;
        return Promise.resolve(
          listing === 1
            ? {
                Versions: [
                  { Key: 'thumbs/v1.jpg', VersionId: 'old', Size: 15 },
                  { Key: 'thumbs/v1.jpg-extra', VersionId: 'other', Size: 20 },
                  { Key: 'thumbs/v1.jpg', VersionId: 'new', Size: 10 },
                ],
                DeleteMarkers: [{ Key: 'thumbs/v1.jpg', VersionId: 'marker' }],
              }
            : {},
        );
      }
      return Promise.resolve({});
    });
    await provider.delete('thumbs/v1.jpg');
    const deletions = send.mock.calls
      .map(([command]) => command)
      .filter((command) => command instanceof DeleteObjectCommand);
    expect(deletions.map((command) => command.input.VersionId)).toEqual(['old', 'new', 'marker']);
    expect(deletions.every((command) => command.input.Key === 'thumbs/v1.jpg')).toBe(true);
  });

  it('keeps a partial deletion retryable', async () => {
    const { provider } = build((command) => {
      if (command instanceof ListObjectVersionsCommand)
        return Promise.resolve({ Versions: [{ Key: 'k', VersionId: 'v1' }] });
      return Promise.reject(new Error('B2 unavailable'));
    });
    await expect(provider.delete('k')).rejects.toThrow('B2 unavailable');
  });

  describe('bucketUsage', () => {
    it('sums a single page', async () => {
      const { provider, send } = build(() =>
        Promise.resolve({
          Versions: [
            { Key: 'a', VersionId: 'v1', Size: 100 },
            { Key: 'a', VersionId: 'v2', Size: 250 },
          ],
          DeleteMarkers: [{ Key: 'a', VersionId: 'm1' }],
          IsTruncated: false,
        }),
      );

      await expect(provider.bucketUsage()).resolves.toEqual({ totalBytes: 350, objectCount: 2 });
      expect(send.mock.calls[0][0]).toBeInstanceOf(ListObjectVersionsCommand);
    });

    it('follows the continuation token across pages', async () => {
      // The reconcile job is the outer safety net for the storage budget; if it
      // stopped after 1000 objects it would under-report and never trip.
      const pages = [
        {
          Versions: [{ Key: 'a', VersionId: 'v1', Size: 1000 }],
          IsTruncated: true,
          NextKeyMarker: 'a',
          NextVersionIdMarker: 'v1',
        },
        {
          Versions: [{ Key: 'b', VersionId: 'v2', Size: 2000 }],
          IsTruncated: true,
          NextKeyMarker: 'b',
          NextVersionIdMarker: 'v2',
        },
        { Versions: [{ Key: 'c', VersionId: 'v3', Size: 3000 }], IsTruncated: false },
      ];
      let call = 0;
      const { provider, send } = build(() => Promise.resolve(pages[call++]));

      await expect(provider.bucketUsage()).resolves.toEqual({ totalBytes: 6000, objectCount: 3 });
      expect(send).toHaveBeenCalledTimes(3);
      expect((send.mock.calls[1][0] as ListObjectVersionsCommand).input).toMatchObject({
        KeyMarker: 'a',
        VersionIdMarker: 'v1',
      });
    });

    it('reports zero for an empty bucket', async () => {
      const { provider } = build(() => Promise.resolve({ IsTruncated: false }));
      await expect(provider.bucketUsage()).resolves.toEqual({ totalBytes: 0, objectCount: 0 });
    });

    it('counts an object with no reported size without corrupting the total', async () => {
      const { provider } = build(() =>
        Promise.resolve({
          Versions: [
            { Key: 'a', VersionId: 'v1', Size: 100 },
            { Key: 'b', VersionId: 'v2' },
          ],
          IsTruncated: false,
        }),
      );
      await expect(provider.bucketUsage()).resolves.toEqual({ totalBytes: 100, objectCount: 2 });
    });
  });
});
