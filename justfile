# Validate without modifying the working tree; optionally pass a Git base and --complete.
check-docs *args:
    scripts/check-serving-patterns {{args}}

# Prove the checker rejects broken catalogs, using disposable copies.
test-checks:
    python3 scripts/test-catalog-checks.py
