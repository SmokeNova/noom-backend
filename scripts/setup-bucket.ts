/**
 * One-off operational script that configures the object-storage bucket.
 *
 *   npm run storage:setup -- https://noom-web.vercel.app
 *
 * Every origin passed as an argument is added to the CORS allow-list alongside
 * `PUBLIC_ORIGIN`. Re-running is safe: both APIs replace the whole
 * configuration rather than appending, so this file is the source of truth.
 *
 * ── Why this exists ─────────────────────────────────────────────────────────
 *
 * Two settings live on the bucket rather than in our code, and neither is
 * optional:
 *
 *  1. **CORS.** The browser uploads video parts *directly* to B2 — that is the
 *     entire point of presigned URLs, and it is why a 150 MB upload never
 *     passes through a 512 MB / 0.1 CPU instance. A cross-origin `PUT` from the
 *     web app is blocked unless the bucket says otherwise.
 *
 *  2. **Lifecycle rules to remove hidden versions and abort incomplete uploads.** When someone
 *     closes the tab mid-upload, the parts already sent stay in the bucket,
 *     invisible to `ListObjects` but fully billed. B2 does not clean these up on
 *     its own. Without this rule they accumulate forever and quietly eat the
 *     free tier the storage governor is built to protect. Overwritten and
 *     soft-deleted object versions also consume storage until removed.
 *
 * This script is deliberately outside `src/`: it is an administrative task run
 * by a human, not application code, which is why it may talk to the AWS SDK
 * directly instead of going through the `StorageProvider` port.
 */
import 'dotenv/config';
import {
  type CORSRule,
  GetBucketCorsCommand,
  GetBucketLifecycleConfigurationCommand,
  HeadBucketCommand,
  type LifecycleRule,
  PutBucketCorsCommand,
  PutBucketLifecycleConfigurationCommand,
  S3Client,
} from '@aws-sdk/client-s3';

/** Abandoned multipart parts are billed storage; one day is generous. */
const ABORT_INCOMPLETE_AFTER_DAYS = 1;

/** B2 caps this at 86400. An hour keeps preflight chatter down. */
const CORS_MAX_AGE_SEC = 3600;

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set. Fill it in .env before running this script.`);
  }
  return value;
}

function buildCorsRules(origins: string[]): CORSRule[] {
  return [
    {
      AllowedOrigins: origins,
      /**
       * PUT uploads parts, GET plays back, HEAD is how the storage governor
       * verifies a completed object's real size. POST and DELETE are absent
       * because the browser never performs either — deletion is server-side.
       */
      AllowedMethods: ['GET', 'PUT', 'HEAD'],
      AllowedHeaders: ['*'],
      /**
       * The one that breaks uploads if you forget it.
       *
       * `CompleteMultipartUpload` must send back the ETag of every part. The
       * browser receives those ETags on the `PUT` responses, but cross-origin
       * JavaScript cannot read a response header unless it is explicitly
       * exposed — so without this line `xhr.getResponseHeader('ETag')` returns
       * null, and every multi-part upload fails at the final step with an error
       * that points nowhere near CORS.
       */
      ExposeHeaders: ['ETag', 'Content-Length', 'x-amz-request-id'],
      MaxAgeSeconds: CORS_MAX_AGE_SEC,
    },
  ];
}

const LIFECYCLE_RULES: LifecycleRule[] = [
  {
    ID: 'cleanup-incomplete-and-old-versions',
    Status: 'Enabled',
    Filter: { Prefix: '' },
    AbortIncompleteMultipartUpload: { DaysAfterInitiation: ABORT_INCOMPLETE_AFTER_DAYS },
    NoncurrentVersionExpiration: { NoncurrentDays: 1 },
  },
];

async function main(): Promise<void> {
  const bucket = required('S3_BUCKET');
  const origins = [...new Set([required('PUBLIC_ORIGIN'), ...process.argv.slice(2)])];

  const s3 = new S3Client({
    endpoint: required('S3_ENDPOINT'),
    region: required('S3_REGION'),
    credentials: {
      accessKeyId: required('S3_ACCESS_KEY_ID'),
      secretAccessKey: required('S3_SECRET_ACCESS_KEY'),
    },
  });

  console.log(`Bucket   : ${bucket}`);
  console.log(`Endpoint : ${process.env.S3_ENDPOINT}`);
  console.log(`Origins  : ${origins.join(', ')}\n`);

  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch (error) {
    const name = error instanceof Error ? error.name : String(error);
    throw new Error(
      `Cannot reach bucket "${bucket}" (${name}).\n` +
        'Check that it exists, that S3_BUCKET matches it exactly, and that the ' +
        'application key is authorised for it.',
    );
  }

  const putCors = () =>
    s3.send(
      new PutBucketCorsCommand({
        Bucket: bucket,
        CORSConfiguration: { CORSRules: buildCorsRules(origins) },
      }),
    );

  try {
    await putCors();
  } catch (error) {
    if (!isNativeCorsConflict(error)) throw error;

    /**
     * A bucket configured through the B2 web console carries **native** CORS
     * rules — ones whose `allowedOperations` name `b2_download_file_by_name`
     * rather than `s3_get`. B2's S3 layer refuses to overwrite those: it answers
     * "The bucket contains B2 Native CORS rules. Please use B2 Native API
     * instead", and there is no S3 call that clears them.
     *
     * The console's default rule is also useless for uploading — `GET`/`HEAD`
     * only, no `PUT`, no exposed `ETag` — so this is the state a real bucket
     * starts in, not an edge case. Clearing the native rules first and letting
     * the S3 call write ours keeps this script the single source of truth.
     */
    console.log('! Bucket carries B2-native CORS rules; clearing them via the native API.');
    await clearNativeCorsRules(bucket);
    await putCors();
  }

  const cors = await s3.send(new GetBucketCorsCommand({ Bucket: bucket }));
  console.log('✓ CORS rules applied:');
  console.log(JSON.stringify(cors.CORSRules, null, 2));

  try {
    await s3.send(
      new PutBucketLifecycleConfigurationCommand({
        Bucket: bucket,
        LifecycleConfiguration: { Rules: LIFECYCLE_RULES },
      }),
    );
    const lifecycle = await s3.send(new GetBucketLifecycleConfigurationCommand({ Bucket: bucket }));
    console.log('\n✓ Lifecycle rules applied:');
    console.log(JSON.stringify(lifecycle.Rules, null, 2));
  } catch (error) {
    /**
     * B2 only accepts S3 lifecycle configuration on versioning-enabled buckets.
     * Not fatal — the equivalent rule can be set in the B2 web console under
     * Bucket Settings → Lifecycle Settings — so report it and carry on rather
     * than failing a run whose CORS half already succeeded.
     */
    const name = error instanceof Error ? error.name : String(error);
    console.warn(`\n! Could not apply lifecycle rules (${name}).`);
    console.warn('  Set "Keep only the last version of the file" plus an abort rule manually:');
    console.warn('  B2 console -> Buckets -> your bucket -> Lifecycle Settings.');
  }

  console.log('\nDone.');
}

function isNativeCorsConflict(error: unknown): boolean {
  return error instanceof Error && /B2 Native CORS rules|B2 Native API/i.test(error.message);
}

/**
 * Empties the bucket's CORS rules through B2's own API, which is the only thing
 * that can remove native ones.
 *
 * Uses the same application key as everything else: a B2 application key *is*
 * the S3 credential pair, `keyID` and `applicationKey`, so nothing extra needs
 * provisioning. It needs the `writeBuckets` capability, which a key scoped to
 * this bucket with read and write already has.
 */
async function clearNativeCorsRules(bucket: string): Promise<void> {
  const credentials = `${required('S3_ACCESS_KEY_ID')}:${required('S3_SECRET_ACCESS_KEY')}`;

  const authResponse = await fetch('https://api.backblazeb2.com/b2api/v3/b2_authorize_account', {
    headers: { Authorization: `Basic ${Buffer.from(credentials).toString('base64')}` },
  });
  if (!authResponse.ok) {
    throw new Error(
      `b2_authorize_account failed: ${authResponse.status} ${await authResponse.text()}`,
    );
  }

  const auth = (await authResponse.json()) as {
    accountId: string;
    authorizationToken: string;
    apiInfo: { storageApi: { apiUrl: string } };
  };
  const apiUrl = auth.apiInfo.storageApi.apiUrl;

  const call = async (name: string, body: unknown): Promise<unknown> => {
    const response = await fetch(`${apiUrl}/b2api/v3/${name}`, {
      method: 'POST',
      headers: { Authorization: auth.authorizationToken, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok)
      throw new Error(`${name} failed: ${response.status} ${await response.text()}`);
    return response.json();
  };

  const { buckets } = (await call('b2_list_buckets', {
    accountId: auth.accountId,
    bucketName: bucket,
  })) as { buckets: { bucketId: string }[] };

  if (!buckets[0]) throw new Error(`b2_list_buckets returned no bucket named "${bucket}"`);

  await call('b2_update_bucket', {
    accountId: auth.accountId,
    bucketId: buckets[0].bucketId,
    corsRules: [],
  });
}

main().catch((error: unknown) => {
  console.error(`\n${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
