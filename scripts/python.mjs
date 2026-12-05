#!/usr/bin/env node
// The Store `python3` on Windows is a stub, so Windows runs `py -3`.
import { spawnSync } from "node:child_process";

const candidates =
  process.platform === "win32"
    ? [
        ["py", ["-3"]],
        ["python", []],
      ]
    : [
        ["python3", []],
        ["python", []],
      ];

for (const [command, prefix] of candidates) {
  const result = spawnSync(command, [...prefix, ...process.argv.slice(2)], { stdio: "inherit" });
  if (result.error?.code === "ENOENT") continue;
  process.exit(result.status ?? 1);
}
console.error(`python.mjs: no Python 3 interpreter found (tried ${candidates.map(([c]) => c).join(", ")})`);
process.exit(127);
