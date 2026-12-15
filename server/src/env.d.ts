/** Settings that aren't in wrangler.jsonc, because each server has its own. */
interface Env {
  GARAGE: DurableObjectNamespace<import('./garage').Garage>;
  DIRECTORY: DurableObjectNamespace<import('./directory').Directory>;
  /** Needed to start or recover a garage. At least 16 characters. */
  SETUP_CODE?: string;
  /** "owner/name" of the private backup repo. */
  GITHUB_REPO?: string;
  /** A key that can only write to that repo. */
  GITHUB_TOKEN?: string;
  /** Only for tests. */
  GITHUB_API?: string;
  PHOTOS?: R2Bucket;
}
