/**
 * Turns a folder from the backup repo into a file for Import data:
 *   npm run restore -- <folder with base.json> [output file]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const [, , folder, output = 'pitbox-restored.json'] = process.argv;

if (!folder || !existsSync(join(folder, 'base.json'))) {
  console.error('Usage: npm run restore -- <folder with base.json> [output file]');
  process.exit(1);
}

// The app's own code puts the garage back together, so the two can't disagree.
const bundle = join(tmpdir(), `pitbox-restore-${process.pid}.mjs`);

await build({
  stdin: {
    contents: `
      export { restoreBackup } from './src/sync/restore';
      export { openTestDb } from './src/data/test-db';`,
    resolveDir: fileURLToPath(new URL('../..', import.meta.url)),
  },
  alias: { 'expo-crypto': 'node:crypto' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: bundle,
});

const { openTestDb, restoreBackup } = await import(pathToFileURL(bundle).href);
const changes = join(folder, 'changes.jsonl');
const { backup, missingPhotos } = restoreBackup(
  openTestDb(),
  readFileSync(join(folder, 'base.json'), 'utf8'),
  existsSync(changes) ? readFileSync(changes, 'utf8') : '',
  (id) => {
    const file = join(folder, 'photos', `${id}.jpg`);

    return existsSync(file) ? readFileSync(file).toString('base64') : null;
  }
);

writeFileSync(output, JSON.stringify(backup));

const cars = backup.tables.cars.filter((car) => car.deleted_at === null).length;
const photos = Object.keys(backup.photoFiles).length;

console.log(`Saved ${resolve(output)}`);
console.log(`Cars: ${cars}. Photos: ${photos}.`);

if (missingPhotos > 0) {
  console.log(`Photos that aren't in this backup: ${missingPhotos}.`);
}
