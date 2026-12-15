/**
 * The nightly backup: one commit to a private GitHub repo with the copy the
 * garage started from, every change since, and the photos that aren't there yet.
 * server/restore turns it into a file that Import data can read.
 */
import type { WireNumberedChange } from '../../src/sync/protocol';

/** A run on the free plan can make 50 requests. The rest of a backup needs about 10. */
const PHOTOS_A_RUN = 35;

const README = `# Pitbox garage backup

Pitbox's sync server adds to this repo every night that something changed.

To turn a backup into a file that Pitbox can import, see "Restoring a backup" in
https://github.com/Muwusiz/pitbox/blob/main/server/README.md
`;

export interface BackupSource {
  garageId: string;
  base: () => string;
  changes: WireNumberedChange[];
  photoIds: string[];
  photo: (id: string) => Promise<ArrayBuffer | null>;
}

interface TreeItem {
  path: string;
  mode: '100644';
  type: 'blob';
  sha: string;
}

export function backupsAreSetUp(env: Env): boolean {
  return Boolean(env.GITHUB_REPO && env.GITHUB_TOKEN);
}

/** True when everything is backed up, false when another run has to send more photos. */
export async function backUp(env: Env, source: BackupSource): Promise<boolean> {
  const repo = `${env.GITHUB_API || 'https://api.github.com'}/repos/${env.GITHUB_REPO}`;

  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const response = await fetch(`${repo}${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        'User-Agent': 'pitbox-sync',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(`GitHub answered ${response.status} to ${method} ${path.split('?')[0]}`);
    }

    return response.json<T>();
  };

  const info = await call<{ default_branch: string; private: boolean }>('GET', '');

  if (!info.private) {
    throw new Error('The backup repo has to be private');
  }

  const branch = info.default_branch;
  let head: string;

  try {
    head = (await call<{ object: { sha: string } }>('GET', `/git/ref/heads/${branch}`)).object.sha;
  } catch {
    // A new repo has no commits, and the calls below need one.
    const first = await call<{ commit: { sha: string } }>('PUT', '/contents/README.md', {
      message: 'Start backups',
      content: Buffer.from(README).toString('base64'),
      branch,
    });

    head = first.commit.sha;
  }

  const commit = await call<{ tree: { sha: string } }>('GET', `/git/commits/${head}`);
  const tree = await call<{ tree: { path: string }[] }>(
    'GET',
    `/git/trees/${commit.tree.sha}?recursive=1`
  );
  const there = new Set(tree.tree.map((item) => item.path));
  const folder = source.garageId;
  const items: TreeItem[] = [];

  const add = async (path: string, content: string, encoding: 'utf-8' | 'base64') => {
    const { sha } = await call<{ sha: string }>('POST', '/git/blobs', { content, encoding });

    items.push({ path, mode: '100644', type: 'blob', sha });
  };

  if (!there.has(`${folder}/base.json`)) {
    await add(`${folder}/base.json`, source.base(), 'utf-8');
  }

  await add(
    `${folder}/changes.jsonl`,
    source.changes.map((change) => `${JSON.stringify(change)}\n`).join(''),
    'utf-8'
  );

  const missing = source.photoIds.filter((id) => !there.has(`${folder}/photos/${id}.jpg`));

  for (const id of missing.slice(0, PHOTOS_A_RUN)) {
    const bytes = await source.photo(id);

    if (bytes) {
      await add(`${folder}/photos/${id}.jpg`, Buffer.from(bytes).toString('base64'), 'base64');
    }
  }

  const newTree = await call<{ sha: string }>('POST', '/git/trees', {
    base_tree: commit.tree.sha,
    tree: items,
  });

  if (newTree.sha !== commit.tree.sha) {
    const next = await call<{ sha: string }>('POST', '/git/commits', {
      message: `Backup ${new Date().toISOString().slice(0, 10)}`,
      tree: newTree.sha,
      parents: [head],
    });

    await call('PATCH', `/git/refs/heads/${branch}`, { sha: next.sha });
  }

  return missing.length <= PHOTOS_A_RUN;
}
