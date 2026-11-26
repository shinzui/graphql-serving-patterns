# Validate without modifying the working tree; optionally pass a Git base and --complete.
check-docs *args:
    scripts/check-serving-patterns {{args}}
    python3 scripts/check-live-attachment.py

# Prove the checker rejects broken catalogs, using disposable copies.
test-checks:
    python3 scripts/test-catalog-checks.py

# Run the executed evidence harness (needs Bun and network access for the first install).
verify-harness:
    cd fixtures/serving-harness && bun install --frozen-lockfile && bun verify.ts
