#!/usr/bin/env bash
set -euo pipefail

PATTERN='faker|Math\.random|Aditya|Priya|Karthik|Dr\. Rao|FAC-0|CSE-A|dummy|lorem'

MATCHES=$(grep -rnE "$PATTERN" apps/*/src packages/*/src \
  --include='*.ts' --include='*.tsx' \
  --exclude='*.test.ts' --exclude='*.test.tsx' \
  --exclude-dir='__contracts__' --exclude-dir='test' --exclude-dir='testing' --exclude-dir='fixtures' \
  || true)

if [ -n "$MATCHES" ]; then
  FILTERED=$(echo "$MATCHES" | grep -v -F -f scripts/ci/no-mock-data-allowlist.txt || true)
  if [ -n "$FILTERED" ]; then
    echo "ERROR: Prohibited mock/demo pattern found in runtime source:"
    echo "$FILTERED"
    exit 1
  fi
fi

echo "OK: no prohibited mock/demo data found in runtime source."
