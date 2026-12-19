/** Settings that aren't in wrangler.jsonc, because each server has its own. */
interface Env {
  GARAGE: DurableObjectNamespace<import('./garage').Garage>;
  DIRECTORY: DurableObjectNamespace<import('./directory').Directory>;
  TEST_VERSION: DurableObjectNamespace<import('./test-version').TestVersion>;
  REPORTS: DurableObjectNamespace<import('./reports').Reports>;
  /** Needed to start or recover a garage. At least 16 characters. */
  SETUP_CODE?: string;
  /** Optional. Starts garages too, but can't recover them. At least 16 characters. */
  START_KEY?: string;
  /** The id of the only garage whose people can use test versions. */
  DEV_GARAGE?: string;
  /** Publishes test versions. At least 32 characters. */
  UPLOAD_KEY?: string;
  /** "owner/name" of the private backup repo. */
  GITHUB_REPO?: string;
  /** A key that can only write to that repo. */
  GITHUB_TOKEN?: string;
  /** Only for tests. */
  GITHUB_API?: string;
  PHOTOS?: R2Bucket;
}
