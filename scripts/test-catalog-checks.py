#!/usr/bin/env python3
"""Prove the catalog checker rejects broken catalogs, without modifying the real checkout.

Each case copies the catalog into a temporary directory, breaks one thing, runs the checker,
and requires a nonzero exit whose output names the expected reason.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from concurrent.futures import ThreadPoolExecutor
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SOURCE_MAP = 'serving-patterns/architecture/source-map.md'

# A minimal Pattern that is missing its "Evidence" section, with a DocRef so the
# DocRef join passes and the section check is what fails.
BROKEN_PATTERN = '''---
type: Pattern
title: Fixture pattern
description: A fixture pattern missing a required section.
generated:
  by: process:fixture
  at: "2026-11-25T00:00:00Z"
resource: mori://shinzui/graphql-serving-patterns/docs/fixture-pattern
tags: [fixture]
status: current
relationship: supplements
baseline: mori://graphql-hive/gateway
---

# Fixture pattern

## Problem and applicability

x

## Book principle and source layer

x

## Upstream baseline

x

## Serving recommendation

x

## Alternatives and divergences

x

## Failure and recovery

x
'''

FIXTURE_DOCREF = '''      [ Schema.DocRef::{
        , key = "fixture-pattern"
        , kind = Schema.DocKind.Pattern
        , audience = Schema.DocAudience.Module
        , location = Schema.DocLocation.LocalFile "serving-patterns/fixture/fixture-pattern.md"
        }
      , Schema.DocRef::{
        , key = "getting-started"'''


def copy_catalog(work: Path):
    # Concepts link into docs/ (ADRs, validation evidence, friction entries) and fixtures/ (the
    # evidence harness), so the copy needs them for the link check to pass.
    for name in ['serving-patterns', 'book-notes', 'okf', 'scripts', 'docs', 'fixtures']:
        shutil.copytree(ROOT / name, work / name, ignore=shutil.ignore_patterns('node_modules'))
    shutil.copy2(ROOT / 'mori.dhall', work / 'mori.dhall')


def check(case):
    with TemporaryDirectory(prefix='serving-pattern-rejection-') as d:
        work = Path(d)
        copy_catalog(work)
        doc = work / 'serving-patterns/getting-started.md'
        args = []
        if case == 'missing description':
            doc.write_text('\n'.join(x for x in doc.read_text().split('\n') if not x.startswith('description:')))
            expected = 'description'
        elif case == 'broken link':
            doc.write_text(doc.read_text() + '\n[Missing](does-not-exist.md)\n')
            expected = 'does-not-exist'
        elif case == 'stale index':
            p = work / 'serving-patterns/index.md'
            p.write_text(p.read_text() + '\nUnexpected manual edit\n')
            expected = 'Generated index is stale'
        elif case == 'stale book index':
            p = work / 'book-notes/index.md'
            p.write_text(p.read_text() + '\nUnexpected manual edit\n')
            expected = 'Generated index is stale'
        elif case == 'invalid book metadata':
            p = work / 'book-notes/validation.md'
            p.write_text(p.read_text().replace('docId: DOC-1', 'docId: invalid'))
            expected = 'docId'
        elif case == 'direct pdf citation':
            doc.write_text(doc.read_text().replace(
                'sources:\n', 'sources:\n  - resource: mori://shinzui/event-sourcing-full-app-patterns/ebook.pdf\n', 1))
            expected = 'not the PDF'
        elif case == 'missing pattern section':
            (work / 'serving-patterns/fixture').mkdir()
            (work / 'serving-patterns/fixture/fixture-pattern.md').write_text(BROKEN_PATTERN)
            manifest = work / 'mori.dhall'
            text = manifest.read_text()
            anchor = '''      [ Schema.DocRef::{
        , key = "getting-started"'''
            assert anchor in text, 'fixture anchor missing from mori.dhall'
            manifest.write_text(text.replace(anchor, FIXTURE_DOCREF, 1))
            # Re-canonicalize the edited manifest so the freeze check passes and the
            # pattern-section check is what rejects the catalog.
            subprocess.run(['dhall', 'format', 'mori.dhall'], cwd=work, check=True, capture_output=True)
            expected = 'Missing pattern section "Evidence"'
        elif case == 'unfinished coverage':
            source_map = work / SOURCE_MAP
            source_map.write_text(source_map.read_text().replace('"state": "published"', '"state": "planned"', 1)
                                  if '"state": "published"' in source_map.read_text() else source_map.read_text())
            args = ['--complete']
            expected = 'Unfinished coverage'
        elif case == 'invalid disposition':
            source_map = work / SOURCE_MAP
            source_map.write_text(source_map.read_text().replace('"disposition": "supplements"', '"disposition": "copies"', 1))
            expected = 'Invalid disposition'
        else:  # unlogged change
            for cmd in [['git', 'init', '-q'], ['git', 'add', '.'],
                        ['git', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture']]:
                subprocess.run(cmd, cwd=work, check=True, capture_output=True)
            doc.write_text(doc.read_text() + '\nA material change without its log entry.\n')
            args = ['HEAD']
            expected = 'Changed concept requires its nearest log'
        result = subprocess.run(['bun', 'scripts/check-serving-patterns.ts', *args], cwd=work, capture_output=True, text=True)
        output = result.stdout + result.stderr
        if result.returncode == 0 or expected.lower() not in output.lower():
            raise AssertionError(f'{case}: expected rejection containing {expected!r}; got {result.returncode}\n{output}')
        return f'PASS: {case} rejected for the expected reason'


CASES = ['missing description', 'broken link', 'stale index', 'stale book index', 'invalid book metadata',
         'direct pdf citation', 'missing pattern section', 'unlogged change']
SOURCE_MAP_CASES = ['unfinished coverage', 'invalid disposition']

def check_live_attachment_model():
    """The ordering model must refuse to call an unsafe attachment rule safe."""
    script = ROOT / 'scripts/check-live-attachment.py'
    for rule in ['naive', 'read-then-attach']:
        result = subprocess.run(['python3', str(script), '--claim', rule], capture_output=True, text=True)
        if result.returncode == 0 or 'UNSAFE' not in result.stdout:
            raise AssertionError(f'live attachment model accepted the unsafe rule {rule!r}\n{result.stdout}{result.stderr}')
    result = subprocess.run(['python3', str(script), '--claim', 'attach-then-read'], capture_output=True, text=True)
    if result.returncode != 0:
        raise AssertionError(f'live attachment model rejected the recommended rule\n{result.stdout}{result.stderr}')
    return 'PASS: live attachment model rejects naive and read-then-attach, and accepts attach-then-read'


if __name__ == '__main__':
    print(check_live_attachment_model(), flush=True)
    cases = CASES + (SOURCE_MAP_CASES if (ROOT / SOURCE_MAP).exists() else [])
    with ThreadPoolExecutor(max_workers=4) as pool:
        for result in pool.map(check, cases):
            print(result, flush=True)
