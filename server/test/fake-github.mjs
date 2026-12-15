/**
 * Enough of GitHub's API to test backups without an account. Keeps every file in
 * memory: node test/fake-github.mjs 9911, then GET /files for what was committed.
 */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';

const REPO = '/repos/me/backup';
const blobs = new Map();
const trees = new Map([['empty', {}]]);
const commits = new Map();
let head = null;
let broken = false;

const sha = (value) => createHash('sha1').update(value).digest('hex');

const addTree = (files) => {
  const id = sha(JSON.stringify(Object.entries(files).sort()));
  trees.set(id, files);
  return id;
};

const addCommit = (tree, parent, message) => {
  const id = sha(`${tree}${parent}${message}${commits.size}`);
  commits.set(id, { tree, parent, message });
  return id;
};

function answer(method, path, body) {
  if (path === '/break') {
    broken = !broken;
    return [200, { broken }];
  }

  if (path === '/files') {
    const files = head ? trees.get(commits.get(head).tree) : {};
    const list = [];
    for (let id = head; id; id = commits.get(id).parent) list.push(commits.get(id).message);
    return [
      200,
      {
        commits: list,
        files: Object.fromEntries(
          Object.entries(files).map(([name, id]) => [name, blobs.get(id).toString('base64')])
        ),
      },
    ];
  }

  if (broken) return [401, { message: 'Bad credentials' }];

  const route = `${method} ${path.slice(REPO.length).split('?')[0]}`;

  if (route === 'GET ') return [200, { default_branch: 'main', private: true }];
  if (route === 'GET /git/ref/heads/main') return head ? [200, { object: { sha: head } }] : [409, {}];
  if (route === 'PUT /contents/README.md') {
    const id = sha(body.content);
    blobs.set(id, Buffer.from(body.content, 'base64'));
    head = addCommit(addTree({ 'README.md': id }), null, body.message);
    return [201, { commit: { sha: head } }];
  }
  if (route.startsWith('GET /git/commits/')) {
    return [200, { tree: { sha: commits.get(route.split('/').pop()).tree } }];
  }
  if (route.startsWith('GET /git/trees/')) {
    return [200, { tree: Object.keys(trees.get(route.split('/').pop())).map((name) => ({ path: name })) }];
  }
  if (route === 'POST /git/blobs') {
    const bytes = Buffer.from(body.content, body.encoding);
    const id = sha(bytes);
    blobs.set(id, bytes);
    return [201, { sha: id }];
  }
  if (route === 'POST /git/trees') {
    const files = { ...trees.get(body.base_tree) };
    for (const item of body.tree) files[item.path] = item.sha;
    return [201, { sha: addTree(files) }];
  }
  if (route === 'POST /git/commits') {
    return [201, { sha: addCommit(body.tree, body.parents[0], body.message) }];
  }
  if (route === 'PATCH /git/refs/heads/main') {
    head = body.sha;
    return [200, {}];
  }

  return [404, { message: route }];
}

createServer(async (request, response) => {
  let text = '';
  for await (const part of request) text += part;
  const [status, body] = answer(request.method, request.url, text ? JSON.parse(text) : undefined);
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(body));
}).listen(Number(process.argv[2] ?? 9911), '127.0.0.1');
