#!/usr/bin/env node
// Update the AltStore/SideStore source.json for Pitbox.
// Stdlib only, Node 22+.

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const SOURCE_NAME = 'Pitbox';
export const SOURCE_IDENTIFIER = 'com.muwusiz.pitbox.source';
export const BUNDLE_IDENTIFIER = 'com.muwusiz.pitbox';
export const DEVELOPER_NAME = 'Muwusiz';
export const APP_DESCRIPTION =
  'Track your RC cars: electronics, gearing, top speed and maintenance.';

const REQUIRED_OPTIONS = [
  'source',
  'version',
  'build',
  'ipa',
  'url',
  'icon-url',
  'min-os',
];

const USAGE = `Usage:
  node scripts/release/update-source.mjs \\
    --source <path to source.json> \\
    --version <version> \\
    --build <build number> \\
    --ipa <path to .ipa> \\
    --url <download URL> \\
    --icon-url <icon URL> \\
    --min-os <minimum iOS version> \\
    [--date <ISO 8601 date>] \\
    [--notes <release notes>]`;

/** Build the default AltStore source document for Pitbox. */
export function createSource(iconURL) {
  return {
    name: SOURCE_NAME,
    identifier: SOURCE_IDENTIFIER,
    apps: [
      {
        name: SOURCE_NAME,
        bundleIdentifier: BUNDLE_IDENTIFIER,
        developerName: DEVELOPER_NAME,
        localizedDescription: APP_DESCRIPTION,
        iconURL,
        appPermissions: {
          entitlements: [],
          privacy: {},
        },
        versions: [],
      },
    ],
  };
}

/** Build one AltStore version entry. */
export function createVersionEntry({ version, build, url, size, minOS, date, notes }) {
  return {
    version,
    buildVersion: String(build),
    date: date ?? new Date().toISOString(),
    downloadURL: url,
    size,
    minOSVersion: String(minOS),
    localizedDescription:
      typeof notes === 'string' && notes.trim() !== '' ? notes : `Pitbox ${version}`,
  };
}

/**
 * Pure update: prepend a version entry to the Pitbox app, replacing an existing
 * entry with the same version + build. Returns a new source object.
 */
export function updateSource(source, entry) {
  const { iconURL, ...versionEntry } = entry;
  const apps = Array.isArray(source.apps) ? source.apps : [];
  const appIndex = apps.findIndex((app) => app.bundleIdentifier === BUNDLE_IDENTIFIER);
  if (appIndex === -1) {
    throw new Error(`source.json has no app with bundleIdentifier ${BUNDLE_IDENTIFIER}`);
  }

  const app = apps[appIndex];
  const versions = Array.isArray(app.versions) ? app.versions : [];
  const remaining = versions.filter(
    (existing) =>
      !(
        existing.version === versionEntry.version &&
        String(existing.buildVersion) === String(versionEntry.buildVersion)
      ),
  );

  const nextApps = apps.slice();
  nextApps[appIndex] = {
    ...app,
    iconURL: iconURL ?? app.iconURL,
    versions: [versionEntry, ...remaining],
  };

  return { ...source, apps: nextApps };
}

/**
 * Read or create source.json, compute the IPA size, prepend the new version and
 * write pretty JSON with a trailing newline.
 */
export function updateSourceFile({
  sourcePath,
  version,
  build,
  ipa,
  url,
  iconURL,
  minOS,
  date,
  notes,
}) {
  if (!existsSync(ipa)) {
    throw new Error(`IPA not found: ${ipa}`);
  }

  const size = statSync(ipa).size;
  const entry = createVersionEntry({ version, build, url, size, minOS, date, notes });

  let source;
  if (existsSync(sourcePath)) {
    const raw = readFileSync(sourcePath, 'utf8');
    try {
      source = JSON.parse(raw);
    } catch (error) {
      throw new Error(`Could not parse ${sourcePath}: ${error.message}`);
    }
  } else {
    source = createSource(iconURL);
  }

  // Keep the source icon in sync with the release icon.
  const withIcon = {
    ...source,
    apps: (source.apps ?? []).map((app) =>
      app.bundleIdentifier === BUNDLE_IDENTIFIER ? { ...app, iconURL } : app,
    ),
  };

  const updated = updateSource(withIcon, { ...entry, iconURL });
  writeFileSync(sourcePath, `${JSON.stringify(updated, null, 2)}\n`);

  return { source: updated, entry };
}

/** Parse CLI arguments, throwing a clear error for missing or malformed input. */
export function parseArgs(argv) {
  const options = {};

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }
    if (!arg.startsWith('--')) {
      throw new Error(`Unexpected argument: ${arg}`);
    }

    const key = arg.slice(2);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) {
      throw new Error(`Missing value for --${key}`);
    }
    options[key] = value;
    i += 1;
  }

  if (options.help) {
    return options;
  }

  const missing = REQUIRED_OPTIONS.filter((key) => !options[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required argument(s): ${missing.map((key) => `--${key}`).join(', ')}`,
    );
  }

  if (options.date !== undefined && Number.isNaN(Date.parse(options.date))) {
    throw new Error(`Invalid --date value: ${options.date}`);
  }

  return options;
}

/** CLI entry point. Throws on bad input. */
export function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const { entry } = updateSourceFile({
    sourcePath: options.source,
    version: options.version,
    build: options.build,
    ipa: options.ipa,
    url: options.url,
    iconURL: options['icon-url'],
    minOS: options['min-os'],
    date: options.date,
    notes: options.notes,
  });

  console.log(
    `Updated ${options.source}: Pitbox ${entry.version} (${entry.buildVersion}), ${entry.size} bytes.`,
  );
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  try {
    main();
  } catch (error) {
    console.error(`update-source: ${error.message}`);
    process.exitCode = 1;
  }
}
