#!/usr/bin/env python3
"""Finite ordering model of a live screen: one query, one subscription, a few changes.

It enumerates every interleaving of the steps below and checks two properties for the client's
view of one live boundary:

  converges   once everything has settled, the client shows the owner's latest revision;
  monotone    the client never replaces a revision with an older one.

This is a model of ordering only. It does not test a network, a database, authorization or a
real client. Usage:

    python3 scripts/check-live-attachment.py            # run every rule and check the expectations
    python3 scripts/check-live-attachment.py --claim naive   # assert that a rule is safe (exits 1 if not)
"""
import sys
from itertools import count

CHANGES = 3

# Server-side attachment rules.
#   naive              subscribe with no snapshot: only changes after the attach produce events
#   read-then-attach   read the snapshot first, then start listening
#   attach-then-read   start listening first, then read the snapshot   (recommended)
SERVER_RULES = ('naive', 'read-then-attach', 'attach-then-read')
# Client-side start rules.
#   after-response     start the subscription after the query's response has been applied
#   in-parallel        start both at once and apply payloads as they arrive
#   in-parallel+guard  start both at once and never apply an older revision of the node
CLIENT_RULES = ('after-response', 'in-parallel', 'in-parallel+guard')

# What each combination must show. The recommended design is the first line.
EXPECTED = {
    ('attach-then-read', 'after-response'): dict(lost=False, regressed=False),
    ('attach-then-read', 'in-parallel'): dict(lost=True, regressed=True),
    ('attach-then-read', 'in-parallel+guard'): dict(lost=False, regressed=False),
    ('read-then-attach', 'after-response'): dict(lost=True, regressed=False),
    ('naive', 'after-response'): dict(lost=True, regressed=False),
}


def steps_for(server_rule):
    base = ['query_read', 'query_deliver', 'sub_start', 'sub_attach']
    if server_rule != 'naive':
        base += ['snapshot_read', 'snapshot_deliver']
    return base + [f'change_{i}' for i in range(CHANGES)] + [f'event_{i}' for i in range(CHANGES)]


def before(server_rule, client_rule):
    """Pairs (a, b): step a must come before step b."""
    pairs = [('query_read', 'query_deliver'), ('sub_start', 'sub_attach')]
    if client_rule == 'after-response':
        pairs.append(('query_deliver', 'sub_start'))
    first_stream_step = 'sub_attach'
    if server_rule == 'attach-then-read':
        pairs += [('sub_attach', 'snapshot_read'), ('snapshot_read', 'snapshot_deliver')]
        first_stream_step = 'snapshot_deliver'
    elif server_rule == 'read-then-attach':
        pairs += [('sub_start', 'snapshot_read'), ('snapshot_read', 'sub_attach'), ('snapshot_read', 'snapshot_deliver')]
        pairs.append(('sub_attach', 'event_0'))
        first_stream_step = 'snapshot_deliver'
    # One stream delivers the snapshot and then the events, in order.
    pairs.append((first_stream_step, 'event_0'))
    for i in range(CHANGES - 1):
        pairs += [(f'change_{i}', f'change_{i + 1}'), (f'event_{i}', f'event_{i + 1}')]
    return pairs


def orderings(steps, pairs):
    """Every ordering of the steps that respects the pairs."""
    needs = {s: {a for a, b in pairs if b == s} for s in steps}

    def extend(done, remaining):
        if not remaining:
            yield tuple(done)
            return
        placed = set(done)
        for s in sorted(remaining):
            if needs[s] <= placed:
                yield from extend(done + [s], remaining - {s})

    yield from extend([], set(steps))


def run(order, client_rule):
    """Play one ordering. Return (converged, monotone)."""
    owner = 0  # the owner's revision of the boundary
    client = None  # the revision the client shows
    attached = False
    dirty = False  # a latched change signal: however many arrive, one wake-up
    held = {}
    monotone = True

    def apply(revision):
        nonlocal client, monotone
        if client_rule == 'in-parallel+guard' and client is not None and revision < client:
            return
        if client is not None and revision < client:
            monotone = False
        client = revision

    def emit_event():
        # A signal carries no data. The event is a fresh read of the owner.
        nonlocal dirty
        if attached and dirty:
            dirty = False
            apply(owner)

    for step in order:
        if step == 'query_read':
            held['query'] = owner
        elif step == 'query_deliver':
            apply(held['query'])
        elif step == 'sub_attach':
            attached = True
        elif step == 'snapshot_read':
            held['snapshot'] = owner
        elif step == 'snapshot_deliver':
            apply(held['snapshot'])
        elif step.startswith('change_'):
            owner += 1
            if attached:
                dirty = True
        elif step.startswith('event_'):
            emit_event()
    emit_event()  # let the system settle: a latched signal is always served
    return client == owner, monotone


def explore(server_rule, client_rule):
    steps = steps_for(server_rule)
    pairs = before(server_rule, client_rule)
    total = lost = regressed = 0
    example = None
    for order in orderings(steps, pairs):
        total += 1
        converged, monotone = run(order, client_rule)
        lost += not converged
        regressed += not monotone
        if example is None and not (converged and monotone):
            example = order
    return total, lost, regressed, example


def main(argv):
    if len(argv) == 3 and argv[1] == '--claim':
        server_rule = argv[2]
        if server_rule not in SERVER_RULES:
            sys.exit(f'Unknown rule {server_rule!r}. Choose one of: {", ".join(SERVER_RULES)}')
        total, lost, regressed, example = explore(server_rule, 'after-response')
        if lost or regressed:
            print(f'UNSAFE: {server_rule}: {lost} of {total} orderings lose an update, {regressed} regress.')
            print('Example: ' + ' > '.join(example))
            sys.exit(1)
        print(f'SAFE: {server_rule}: {total} orderings, none loses an update, none regresses.')
        return
    if len(argv) != 1:
        sys.exit(__doc__)
    failures = []
    for number, ((server_rule, client_rule), expected) in zip(count(1), EXPECTED.items()):
        total, lost, regressed, example = explore(server_rule, client_rule)
        ok = (lost > 0) == expected['lost'] and (regressed > 0) == expected['regressed']
        print(f'{"PASS" if ok else "FAIL"}: {server_rule}, client starts {client_rule}: '
              f'{total} orderings, {lost} lose an update, {regressed} regress.')
        if example and ok:
            print('      example: ' + ' > '.join(example))
        if not ok:
            failures.append((server_rule, client_rule))
    print(f'Scope: one boundary, {CHANGES} changes, ordering only. No network, database, authorization or client library.')
    if failures:
        sys.exit(f'{len(failures)} expectation(s) failed: {failures}')


if __name__ == '__main__':
    main(sys.argv)
