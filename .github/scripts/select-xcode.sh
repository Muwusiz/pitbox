#!/usr/bin/env bash
# Select the newest Xcode 26 installed on the macOS runner.
set -euo pipefail

echo "Looking for Xcode 26 installations in /Applications..."

shopt -s nullglob
candidates=(/Applications/Xcode_26*.app)
shopt -u nullglob

if (( ${#candidates[@]} == 0 )); then
  echo "::error::No Xcode 26 found. Expected /Applications/Xcode_26*.app on the runner."
  echo "Installed Xcode versions:"
  ls -d /Applications/Xcode*.app 2>/dev/null || echo "  (none)"
  exit 1
fi

newest=$(printf '%s\n' "${candidates[@]}" | sort -V | tail -n 1)
developer_dir="$newest/Contents/Developer"

if [ ! -d "$developer_dir" ]; then
  echo "::error::$newest does not contain Contents/Developer."
  exit 1
fi

echo "Selecting $newest"
sudo xcode-select -s "$developer_dir"

echo "Active Xcode:"
xcodebuild -version
