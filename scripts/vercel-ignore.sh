#!/usr/bin/env bash
# Vercel's ignore step: exit 0 skips the deploy, exit 1 builds.
base="${VERCEL_GIT_PREVIOUS_SHA:-HEAD^}"
# No base commit in the clone (after a force-push): build, since nothing can be compared.
git cat-file -e "$base^{commit}" 2>/dev/null || exit 1
git diff --quiet "$base" HEAD -- . ../../packages/skills-viewer ../../package.json \
  ../../pnpm-lock.yaml ../../pnpm-workspace.yaml ../../vite.config.ts && exit 0
exit 1
