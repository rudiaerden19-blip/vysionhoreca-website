#!/usr/bin/env bash
# Vercel Ignore Build Step: exit 0 = skip deploy, exit 1 = do deploy.
set -euo pipefail
ref="${VERCEL_GIT_COMMIT_REF:-}"
if [[ "$ref" == dependabot/* ]]; then
  echo "Skip Vercel build for Dependabot branch: $ref"
  exit 0
fi
exit 1