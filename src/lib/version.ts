export function formatVersion(version: string, build: string): string {
  const trimmedBuild = build.trim();

  return trimmedBuild.length > 0 ? `${version} (${trimmedBuild})` : version;
}
