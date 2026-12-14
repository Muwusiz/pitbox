#!/usr/bin/env bash
# Find an iOS 26 simulator runtime, create and boot an iPhone simulator, and
# export SIMULATOR_UDID for later workflow steps.
set -euo pipefail

echo "Looking for an available iOS 26 simulator runtime..."

runtime_line=$(xcrun simctl list runtimes --json | node -e '
let input = "";
process.stdin.on("data", (chunk) => {
  input += chunk;
});
process.stdin.on("end", () => {
  const runtimes = (JSON.parse(input).runtimes || []).filter(
    (runtime) =>
      runtime.isAvailable !== false && /^iOS 26(\.|$)/.test(runtime.name || ""),
  );
  runtimes.sort((a, b) =>
    String(a.version).localeCompare(String(b.version), undefined, {
      numeric: true,
    }),
  );
  if (runtimes.length === 0) {
    console.error("No available iOS 26 runtime found.");
    process.exit(1);
  }
  const newest = runtimes[runtimes.length - 1];
  console.log(newest.identifier + "\t" + newest.name);
});
') || {
  echo "::error::No available iOS 26 simulator runtime found."
  exit 1
}

IFS=$'\t' read -r runtime_id runtime_name <<< "$runtime_line"

if [ -z "${runtime_id:-}" ]; then
  echo "::error::No available iOS 26 simulator runtime found."
  exit 1
fi

echo "Using runtime: $runtime_name ($runtime_id)"

device_candidates=$(xcrun simctl list devicetypes --json | node -e '
let input = "";
process.stdin.on("data", (chunk) => {
  input += chunk;
});
process.stdin.on("end", () => {
  const all = (JSON.parse(input).devicetypes || []).filter((device) =>
    /^iPhone/.test(device.name || ""),
  );
  const number = (name) => {
    const match = String(name).match(/(\d+)/);
    return match ? Number(match[1]) : 0;
  };
  const byNewest = (a, b) => number(b.name) - number(a.name);
  const plainPro = all.filter((device) => /^iPhone \d+ Pro$/.test(device.name)).sort(byNewest);
  const anyPro = all.filter((device) => /Pro/.test(device.name)).sort(byNewest);
  const rest = all.filter((device) => !/Pro/.test(device.name)).sort(byNewest);
  const seen = new Set();
  for (const device of [...plainPro, ...anyPro, ...rest]) {
    if (!seen.has(device.identifier)) {
      seen.add(device.identifier);
      console.log(device.identifier);
    }
  }
});
') || {
  echo "::error::Could not list iPhone simulator device types."
  exit 1
}

if [ -z "$device_candidates" ]; then
  echo "::error::No iPhone simulator device types found."
  exit 1
fi

sim_name="Pitbox CI $(date +%Y%m%d-%H%M%S)"
udid=""
chosen_type=""

while IFS= read -r device_type; do
  [ -z "$device_type" ] && continue
  if created=$(xcrun simctl create "$sim_name" "$device_type" "$runtime_id" 2>/dev/null); then
    udid="$created"
    chosen_type="$device_type"
    break
  fi
done <<< "$device_candidates"

if [ -z "$udid" ]; then
  echo "::error::Could not create a simulator for $runtime_name with any available iPhone device type."
  exit 1
fi

echo "Created simulator: $sim_name"
echo "Device type: $chosen_type"
echo "Runtime: $runtime_name"

xcrun simctl boot "$udid"
xcrun simctl bootstatus "$udid" -b

echo "Simulator booted: $sim_name ($udid) on $runtime_name"

if [ -n "${GITHUB_ENV:-}" ]; then
  {
    echo "SIMULATOR_UDID=$udid"
    echo "SIMULATOR_NAME=$sim_name"
    echo "SIMULATOR_RUNTIME=$runtime_name"
  } >> "$GITHUB_ENV"
fi
