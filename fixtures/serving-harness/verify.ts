// Run every check and print a transcript: bun verify.ts
// A check fails the run when an assertion fails. Lines starting with "obs" are observations.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unifiedGraphHandler, useQueryPlan } from '@graphql-hive/router-runtime';
import { buildSubgraphs, compose, createServingGateway, query, request, subscribe, type Serving } from './gateway';
import { createSubgraphBuilder, createWorld, cursorOf, encodeGlobalID as g } from './runtime';

const results: string[] = [];
let failed = 0;
async function check(name: string, run: (obs: (line: string) => void) => Promise<void>) {
  const notes: string[] = [];
  try {
    let timer: ReturnType<typeof setTimeout>;
    await Promise.race([
      run((line) => notes.push(`  obs  ${line}`)),
      new Promise((_, reject) => (timer = setTimeout(() => reject(new Error('timed out after 10s')), 10_000))),
    ]).finally(() => clearTimeout(timer));
    results.push(`PASS ${name}`, ...notes);
  } catch (error) {
    failed++;
    results.push(`FAIL ${name}`, ...notes, `  ${String((error as Error).message).split('\n').slice(0, 6).join('\n  ')}`);
  }
}
const version = (name: string) => JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8')).version as string;
const subgraphsCalled = (s: Serving) => s.calls.map((c) => c.subgraph);
const event = async (sub: Awaited<ReturnType<typeof subscribe>>, timeoutMs?: number) => {
  const next = await sub.next(timeoutMs);
  return 'payload' in next ? next.payload : next;
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

const SCREEN = /* GraphQL */ `
  query DocumentDiscussionScreen($id: ID!) {
    viewer { id displayName }
    document(id: $id) {
      id title revision
      discussion {
        id revision closed
        messages(first: 20) {
          visibleAsOf { scope sequence }
          edges { cursor node { id body author { id displayName } } }
          pageInfo { hasNextPage endCursor }
        }
      }
    }
  }
`;
const POST = /* GraphQL */ `
  mutation PostMessage($requestId: String!, $threadId: ID!, $body: String!) {
    postMessage(requestId: $requestId, threadId: $threadId, body: $body) {
      __typename
      ... on MutationPostMessageSuccess {
        data { replayed visibleAsOf { scope sequence } message { id body author { displayName } } thread { id revision } }
      }
      ... on MutationRejection { message }
    }
  }
`;
const NODE_UPDATED = /* GraphQL */ `
  subscription ThreadUpdated($id: ID!) {
    nodeUpdated(id: $id) {
      visibleAsOf { scope sequence }
      node { __typename id ... on Thread { revision closed } }
    }
  }
`;
const EDGE_ADDED = /* GraphQL */ `
  subscription ThreadMessageAdded($threadId: ID!, $after: String) {
    threadMessageEdgeAdded(threadId: $threadId, after: $after) {
      cursor visibleAsOf { scope sequence } node { id body author { displayName } }
    }
  }
`;

// ------------------------------------------------------------------ composition
await check('composition: four Pothos subgraphs compose, with the federation, relay and dataloader plugins in one builder', async (obs) => {
  const { subgraphs, result } = compose();
  assert.equal(result.errors?.length ?? 0, 0, result.errors?.map((e) => e.message).join('; '));
  const sdl = result.publicSdl!;
  for (const type of ['Document', 'Thread', 'Message', 'Principal']) assert.match(sdl, new RegExp(`type ${type} implements Node`));
  assert.match(sdl, /node\(id: ID!\): Node/);
  assert.equal(sdl.match(/^type PageInfo/gm)?.length, 1);
  obs(`subgraphs: ${subgraphs.map((s) => s.manifest.name).join(', ')}`);
  obs(`Node is declared in ${subgraphs.length} subgraphs and composes as one interface with 4 implementers`);
});

await check('composition: a second subgraph that defines an owned field is rejected at build time', async (obs) => {
  const intruder = createSubgraphBuilder();
  const Document = intruder.objectRef<{ id: string }>('Document');
  intruder.node(Document, { id: { resolve: (d) => d.id }, fields: (t) => ({ title: t.string({ nullable: false, resolve: () => 'mine' }) }) });
  intruder.asEntity(Document, { key: intruder.selection<{ id: string }>('id'), resolveReference: (ref) => ref });
  const manifest = { name: 'intruder', adapts: [], nodes: {}, extends: [] };
  const { result } = compose([...buildSubgraphs(), { manifest, schema: intruder.toSubGraphSchema({}) }]);
  assert.ok(result.errors?.length);
  assert.equal(result.supergraphSdl, undefined);
  obs(`composition error: ${result.errors![0]!.message.split('\n')[0]}`);
});

await check('pin guard: the installed @apollo/subgraph still exports what @pothos/plugin-federation imports', async (obs) => {
  const internals = await import('@apollo/subgraph/dist/types.js');
  for (const name of ['EntityType', 'entitiesField', 'serviceField']) assert.ok(name in internals, `${name} is missing`);
  obs(`@apollo/subgraph ${version('@apollo/subgraph')}: 2.15.0 and later no longer export these three names`);
});

// ------------------------------------------------------------------ in-process execution
await check('in-process: a federated supergraph runs through createGatewayRuntime with local executors', async (obs) => {
  const s = createServingGateway();
  const r = await query(s, SCREEN, { id: g('Document', 'd1') });
  assert.equal(r.errors, undefined);
  assert.equal(r.data.document.title, 'Quarterly plan');
  assert.equal(r.data.document.discussion.messages.edges.length, 3);
  assert.equal(r.data.document.discussion.messages.edges[1].node.author.displayName, 'Grace');
  assert.deepEqual([...new Set(s.transportKinds)], ['http']);
  obs(`subgraph executions, in order: ${subgraphsCalled(s).join(' -> ')}`);
  obs(`transport kind the supergraph asked for: ${[...new Set(s.transportKinds)].join(', ')} (ignored: every executor is local)`);
});

await check('request context: one object is built per operation and reaches every subgraph by reference', async (obs) => {
  const s = createServingGateway();
  await query(s, SCREEN, { id: g('Document', 'd1') });
  assert.equal(s.contexts.length, 1);
  assert.ok(s.calls.length >= 4);
  assert.ok(s.calls.every((c) => c.serving === s.contexts[0]));
  assert.deepEqual([...s.contexts[0]!.seenBy].sort(), ['conversations', 'directory', 'documents']);
  obs(`${s.calls.length} subgraph executions shared context ${s.contexts[0]!.requestId}`);
});

await check('batching: loaders keyed by owner operation and one authorization batcher are shared across subgraphs', async (obs) => {
  const s = createServingGateway();
  await query(s, SCREEN, { id: g('Document', 'd1') });
  const calls = s.world.calls;
  const principalIds = calls.filter((c) => c.startsWith('directory.principalsGetMany')).join(' ').match(/p\d/g) ?? [];
  // three messages by two authors, plus the viewer: each principal is fetched once
  assert.deepEqual([...principalIds].sort(), ['p1', 'p2']);
  assert.equal(calls.filter((c) => c.startsWith('documents.getMany')).length, 1);
  assert.equal(calls.filter((c) => c.startsWith('conversations.messagesByThread')).length, 1);
  assert.deepEqual(calls.filter((c) => c.startsWith('authorization.')), ['authorization.batchCheck(1)', 'authorization.batchCheck(1)']);
  obs(`owner calls: ${calls.join(' ; ')}`);
  obs(`authorization flushes: ${s.contexts[0]!.scope.authorization.flushes} (one per wave of dependent checks)`);
});

await check('capability fields: one check per row is sent as one authorization call', async (obs) => {
  const s = createServingGateway();
  const r = await query(
    s,
    `query($id: ID!) { node(id: $id) { ... on Thread { messages(first: 20) { edges { node { id viewerCanEdit } } } } } }`,
    { id: g('Thread', 't1') },
  );
  assert.equal(r.errors, undefined);
  assert.equal(r.data.node.messages.edges.length, 3);
  const authorization = s.world.calls.filter((c) => c.startsWith('authorization.batchCheck'));
  assert.deepEqual(authorization, ['authorization.batchCheck(1)', 'authorization.batchCheck(3)']);
  obs(`authorization calls: ${authorization.join(' ; ')} (the thread, then three rows together)`);
});

await check('read your writes: the positions of a mutation, the next query and the next event share a scope and an order', async (obs) => {
  const s = createServingGateway();
  const sub = await subscribe(s, NODE_UPDATED, { id: g('Thread', 't1') });
  await event(sub);
  await settle();
  const written = (await query(s, POST, { requestId: 'r-30', threadId: g('Thread', 't1'), body: 'Fourth' })).data.postMessage.data.visibleAsOf;
  const announced = ((await event(sub)) as { data: any }).data.nodeUpdated.visibleAsOf;
  const read = (await query(s, SCREEN, { id: g('Document', 'd1') })).data.document.discussion.messages.visibleAsOf;
  assert.equal(announced.scope, written.scope);
  assert.equal(read.scope, written.scope);
  assert.ok(announced.sequence >= written.sequence);
  assert.ok(read.sequence >= written.sequence);
  obs(`mutation ${written.scope}:${written.sequence}; subscription event ${announced.scope}:${announced.sequence}; later query ${read.scope}:${read.sequence}`);
  await sub.close();
});

await check('authorization unavailable: the read fails closed, and other owners still answer', async (obs) => {
  const s = createServingGateway();
  s.world.owners.authorization.batchCheck = async () => {
    throw new Error('authorization service is down');
  };
  const r = await query(s, `query($id: ID!) { viewer { displayName } document(id: $id) { title } }`, { id: g('Document', 'd1') });
  assert.equal(r.data.document, null);
  assert.equal(r.data.viewer.displayName, 'Ada');
  assert.equal(s.world.calls.filter((c) => c.startsWith('documents.getMany')).length, 0);
  obs(`document -> null with "${r.errors![0].message}"; the document was never fetched; viewer still resolved`);
});

await check('per-subgraph hook: onSubgraphExecute sees each local execution by subgraph name', async (obs) => {
  const seen: string[] = [];
  const s = createServingGateway({ plugins: [{ onSubgraphExecute: ({ subgraphName }: { subgraphName: string }) => void seen.push(subgraphName) }] });
  await query(s, SCREEN, { id: g('Document', 'd1') });
  assert.deepEqual(seen, subgraphsCalled(s));
  obs(`hook saw: ${seen.join(', ')}`);
});

// ------------------------------------------------------------------ node hub
await check('node hub: node(id) is routed by type and resolved by the owner, with one owner fetch', async (obs) => {
  const s = createServingGateway();
  const r = await query(s, `query($id: ID!) { node(id: $id) { __typename id ... on Document { title discussion { id } } } }`, { id: g('Document', 'd1') });
  assert.equal(r.errors, undefined);
  assert.deepEqual(r.data.node, { __typename: 'Document', id: g('Document', 'd1'), title: 'Quarterly plan', discussion: { id: g('Thread', 't1') } });
  assert.equal(s.world.calls.filter((c) => c.startsWith('documents.getMany')).length, 1);
  obs(`subgraph executions: ${subgraphsCalled(s).join(' -> ')}`);
  obs(`the hub's check and the owner's entity resolution shared one documents.getMany call`);
});

const MIXED = /* GraphQL */ `
  query($ids: [ID!]!) {
    nodes(ids: $ids) { __typename id ... on Document { title } ... on Message { body } ... on Principal { displayName } ... on Thread { revision } }
  }
`;
const mixedIds = [g('Document', 'd1'), g('Message', 'm2'), g('Principal', 'p1'), g('Widget', 'w1'), g('Document', 'missing'), g('Document', 'd2'), g('Thread', 't1')];

await check('node hub: unknown, missing and hidden objects are null, without errors', async (obs) => {
  const s = createServingGateway();
  const r = await query(s, MIXED, { ids: mixedIds }, 'p2'); // p2 may not view d2
  assert.equal(r.errors, undefined);
  assert.deepEqual(r.data.nodes.map((n: { __typename: string } | null) => n?.__typename ?? null), ['Document', 'Message', 'Principal', null, null, null, 'Thread']);
  // three documents and one thread, of two owners, are decided in one call, and no decision is asked twice
  assert.deepEqual(s.world.calls.filter((c) => c.startsWith('authorization.')), ['authorization.batchCheck(4)']);
  obs(`nodes -> ${r.data.nodes.map((n: { __typename: string } | null) => n?.__typename ?? 'null').join(', ')}`);
  obs(`owner calls: ${s.world.calls.join(' ; ')}`);
});

await check('node hub defect: a hub that returns a stub without asking the owner invents objects', async (obs) => {
  const s = createServingGateway({ hub: { confirmWithOwner: false } });
  const idsOnly = await query(s, `query($ids: [ID!]!) { nodes(ids: $ids) { __typename id } }`, { ids: [g('Document', 'missing'), g('Document', 'd2')] }, 'p2');
  assert.deepEqual(idsOnly.data.nodes.map((n: { __typename: string } | null) => n?.__typename ?? null), ['Document', 'Document']);
  const withField = await query(s, MIXED, { ids: [g('Document', 'missing')] }, 'p2');
  assert.equal(withField.data.nodes[0], null);
  assert.match(withField.errors![0].message, /Cannot return null for non-nullable field Document.title/);
  obs(`selecting only id: the missing and the hidden document both come back as objects`);
  obs(`selecting a non-null owner field: null, with the error "${withField.errors![0].message}"`);
});

await check('node hub: a malformed ID is an input error, and an unavailable owner fails only its own nodes', async (obs) => {
  const s = createServingGateway();
  const malformed = await query(s, `{ node(id: "!!!") { id } }`);
  assert.equal(malformed.data.node, null);
  assert.equal(malformed.errors![0].extensions.code, 'BAD_USER_INPUT');
  s.world.owners.documents.getMany = async () => {
    throw new Error('documents owner is down');
  };
  const partial = await query(s, MIXED, { ids: [g('Document', 'd1'), g('Message', 'm2')] });
  assert.equal(partial.data.nodes[0], null);
  assert.equal(partial.data.nodes[1].body, 'Second');
  assert.deepEqual(partial.errors!.map((e: { path: unknown[] }) => e.path.slice(0, 2)), [['nodes', 0]]);
  obs(`malformed -> ${malformed.errors![0].extensions.code}; owner down -> nodes[0] null with an error at ${JSON.stringify(partial.errors![0].path)}, nodes[1] resolved`);
});

await check('references: a reference to a missing object keeps its id, and is null with an error once an owner field is selected', async (obs) => {
  const s = createServingGateway();
  s.world.db.messages.get('m1')!.authorId = 'gone';
  const idOnly = await query(s, `query($id: ID!) { node(id: $id) { ... on Message { author { id } } } }`, { id: g('Message', 'm1') });
  assert.deepEqual(idOnly.data.node.author, { id: g('Principal', 'gone') });
  assert.equal(idOnly.errors, undefined);
  const withField = await query(s, `query($id: ID!) { node(id: $id) { ... on Message { body author { id displayName } } } }`, { id: g('Message', 'm1') });
  assert.equal(withField.data.node.author, null);
  assert.equal(withField.data.node.body, 'First');
  assert.match(withField.errors![0].message, /non-nullable field Principal.displayName/);
  obs(`author { id } -> the reference; author { id displayName } -> null, "${withField.errors![0].message}"`);
});

// ------------------------------------------------------------------ mutations
await check('mutation: one owner command, a typed result, and the changed nodes with a position', async (obs) => {
  const s = createServingGateway();
  const r = await query(s, POST, { requestId: 'r-1', threadId: g('Thread', 't1'), body: 'Fourth' }, 'p2');
  assert.equal(r.errors, undefined);
  assert.equal(r.data.postMessage.__typename, 'MutationPostMessageSuccess');
  const data = r.data.postMessage.data;
  assert.deepEqual(data, {
    replayed: false,
    visibleAsOf: { scope: 'conversations', sequence: 4 },
    message: { id: g('Message', 'm4'), body: 'Fourth', author: { displayName: 'Grace' } },
    thread: { id: g('Thread', 't1'), revision: 4 },
  });
  assert.equal(s.world.calls.filter((c) => c.startsWith('conversations.postMessage')).length, 1);
  assert.equal(subgraphsCalled(s)[0], 'conversations');
  obs(`subgraph executions: ${subgraphsCalled(s).join(' -> ')}`);

  const again = await query(s, POST, { requestId: 'r-1', threadId: g('Thread', 't1'), body: 'Fourth' }, 'p2');
  assert.equal(again.data.postMessage.data.replayed, true);
  assert.equal(again.data.postMessage.data.message.id, g('Message', 'm4'));
  assert.equal(s.world.db.messages.size, 4);
  obs(`the same requestId again: replayed=true, same message, nothing written twice`);
});

await check('mutation: an owner rejection is a typed payload member, and a missing sign-in is a top-level error', async (obs) => {
  const s = createServingGateway();
  const closed = await query(s, POST, { requestId: 'r-2', threadId: g('Thread', 't2'), body: 'x' }, 'p1');
  assert.equal(closed.errors, undefined);
  assert.deepEqual(closed.data.postMessage, { __typename: 'ThreadClosed', message: 'The thread is closed' });
  const hidden = await query(s, POST, { requestId: 'r-3', threadId: g('Thread', 't2'), body: 'x' }, 'p2');
  assert.equal(hidden.data.postMessage.__typename, 'ThreadNotFound');
  const anonymous = await query(s, POST, { requestId: 'r-4', threadId: g('Thread', 't1'), body: 'x' }, null);
  assert.equal(anonymous.errors![0].extensions.code, 'UNAUTHENTICATED');
  assert.deepEqual(s.world.calls.filter((c) => c.startsWith('conversations.postMessage')), ['conversations.postMessage(r-2)']);
  const missing = await query(s, POST, { requestId: 'r-6', threadId: g('Thread', 'none'), body: 'x' }, 'p1');
  assert.deepEqual(missing.data.postMessage, hidden.data.postMessage);
  obs(`closed thread -> ${closed.data.postMessage.__typename}; thread the caller may not see -> ${hidden.data.postMessage.__typename}; no sign-in -> ${anonymous.errors![0].extensions.code}; the owner was called once, for the closed thread only`);
});

await check('mutation: a requestId reused for a different request is a caller error, and nothing is written', async (obs) => {
  const s = createServingGateway();
  await query(s, POST, { requestId: 'r-5', threadId: g('Thread', 't1'), body: 'Fourth' });
  const conflict = await query(s, POST, { requestId: 'r-5', threadId: g('Thread', 't1'), body: 'Something else' });
  assert.equal(conflict.errors![0].extensions.code, 'REQUEST_ID_CONFLICT');
  assert.equal(s.world.db.messages.size, 4);
  obs(`same requestId, different body -> ${conflict.errors![0].extensions.code}; ${s.world.db.messages.size} messages stored`);
});

// ------------------------------------------------------------------ live screens
await check('nodeUpdated: a snapshot on attach, then one owner-resolved event per change', async (obs) => {
  const s = createServingGateway();
  const sub = await subscribe(s, NODE_UPDATED, { id: g('Thread', 't1') });
  assert.match(sub.contentType ?? '', /text\/event-stream/);
  const first = (await event(sub)) as { data: any };
  assert.deepEqual(first.data.nodeUpdated, { visibleAsOf: null, node: { __typename: 'Thread', id: g('Thread', 't1'), revision: 3, closed: false } });
  await settle();
  await query(s, POST, { requestId: 'r-10', threadId: g('Thread', 't1'), body: 'Fourth' }, 'p2');
  const second = (await event(sub)) as { data: any };
  assert.deepEqual(second.data.nodeUpdated, { visibleAsOf: { scope: 'conversations', sequence: 4 }, node: { __typename: 'Thread', id: g('Thread', 't1'), revision: 4, closed: false } });
  const subscription = s.contexts[0]!;
  assert.ok(s.calls.filter((c) => c.serving === subscription).length >= 3);
  assert.equal(subscription.principalId, 'p1');
  assert.ok(subscription.scopes >= 2);
  obs(`subgraph executions for the subscription: ${s.calls.filter((c) => c.serving === subscription).map((c) => c.subgraph).join(' -> ')}`);
  obs(`one context for the whole subscription, ${subscription.scopes} read scopes`);
  await sub.close();
  await settle();
  assert.equal(s.world.activeListeners(), 0);
  obs(`after the client disconnects: ${s.world.activeListeners()} listeners remain`);
});

await check('subscription defect: one read scope for the whole subscription serves a stale object', async (obs) => {
  const s = createServingGateway({ world: createWorld({ scopePerEvent: false }) });
  const sub = await subscribe(s, NODE_UPDATED, { id: g('Thread', 't1') });
  await event(sub);
  await settle();
  await query(s, POST, { requestId: 'r-11', threadId: g('Thread', 't1'), body: 'Fourth' }, 'p2');
  const second = (await event(sub)) as { data: any };
  assert.equal(second.data.nodeUpdated.visibleAsOf.sequence, 4);
  assert.equal(second.data.nodeUpdated.node.revision, 3); // the owner is at 4
  assert.equal(s.world.db.threads.get('t1')!.revision, 4);
  obs(`the event says visibleAsOf sequence 4 and carries revision ${second.data.nodeUpdated.node.revision}: the loader cached the thread at attach time`);
  await sub.close();
});

await check('attachment: a change that lands between the attach and the snapshot is delivered', async (obs) => {
  const s = createServingGateway();
  s.world.hooks.afterAttach = () => {
    s.world.hooks.afterAttach = undefined;
    const thread = s.world.db.threads.get('t1')!;
    thread.closed = true;
    thread.revision = 9;
    s.world.publishChange('Thread', 't1', 9);
  };
  const sub = await subscribe(s, NODE_UPDATED, { id: g('Thread', 't1') });
  const first = (await event(sub)) as { data: any };
  const second = (await event(sub, 500)) as { data: any };
  assert.equal(first.data.nodeUpdated.node.revision, 9); // the snapshot already reads the new state
  assert.equal(second.data?.nodeUpdated.visibleAsOf.sequence, 9);
  obs(`eager attach: snapshot at revision ${first.data.nodeUpdated.node.revision}, then the signal's event (sequence ${second.data.nodeUpdated.visibleAsOf.sequence})`);
  await sub.close();
});

await check('attachment defect: an iterator that is not yet listening loses the same change', async (obs) => {
  const s = createServingGateway({ hub: { lazyAttach: true } });
  s.world.hooks.afterAttach = () => {
    s.world.hooks.afterAttach = undefined;
    s.world.publishChange('Thread', 't1', 9);
  };
  const sub = await subscribe(s, NODE_UPDATED, { id: g('Thread', 't1') });
  await event(sub);
  const second = await event(sub, 300);
  assert.deepEqual(second, { timeout: true });
  obs(`lazy attach: the snapshot arrives and the signal published before the first next() never does`);
  await sub.close();
});

await check('connection subscription: edges after the cursor first, then live edges, in order and once', async (obs) => {
  const s = createServingGateway();
  const screen = await query(s, SCREEN, { id: g('Document', 'd1') });
  const endCursor = screen.data.document.discussion.messages.pageInfo.endCursor;
  assert.equal(endCursor, cursorOf('m3'));
  // a message is posted after the query and before the subscription attaches
  await query(s, POST, { requestId: 'r-20', threadId: g('Thread', 't1'), body: 'Fourth' }, 'p2');
  const sub = await subscribe(s, EDGE_ADDED, { threadId: g('Thread', 't1'), after: endCursor });
  const bodies: string[] = [];
  bodies.push(((await event(sub)) as { data: any }).data.threadMessageEdgeAdded.node.body);
  await settle();
  // three posts at once: their signals are latched, and every edge still arrives once, in order
  await Promise.all(['Fifth', 'Sixth', 'Seventh'].map((body, i) => query(s, POST, { requestId: `r-2${i + 1}`, threadId: g('Thread', 't1'), body }, 'p1')));
  for (let i = 0; i < 3; i++) bodies.push(((await event(sub)) as { data: any }).data.threadMessageEdgeAdded.node.body);
  assert.deepEqual(bodies, ['Fourth', 'Fifth', 'Sixth', 'Seventh']);
  assert.deepEqual(await event(sub, 200), { timeout: true });
  obs(`edges delivered: ${bodies.join(', ')}; the first was written between the query and the attach`);
  await sub.close();
});

await check('connection: a cursor the owner does not recognize is an input error, not a restart', async (obs) => {
  const s = createServingGateway();
  const r = await query(s, `query($id: ID!, $after: String) { node(id: $id) { ... on Thread { revision messages(first: 5, after: $after) { edges { cursor } } } } }`, { id: g('Thread', 't1'), after: cursorOf('nope') });
  assert.equal(r.errors![0].extensions.code, 'BAD_USER_INPUT');
  assert.equal(r.data.node, null);
  obs(`unknown cursor -> ${r.errors![0].extensions.code}`);
});

await check('live boundary ends: RESYNC_REQUIRED past the backlog limit, FORBIDDEN on revocation, NOT_FOUND at the start', async (obs) => {
  const s = createServingGateway();
  // a cursor further behind than the backlog limit is not replayed
  const behind = createServingGateway({ world: createWorld({ backlogLimit: 1 }) });
  const edges = await subscribe(behind, EDGE_ADDED, { threadId: g('Thread', 't1'), after: cursorOf('m1') });
  const reset = (await event(edges)) as { errors: any[]; data?: unknown };
  assert.equal(reset.errors[0].extensions.code, 'RESYNC_REQUIRED');
  assert.equal(reset.data ?? null, null);
  assert.deepEqual(await event(edges), { complete: true });

  const node = await subscribe(s, NODE_UPDATED, { id: g('Thread', 't1') }, 'p2');
  await event(node);
  await settle();
  s.world.db.viewers.get('d1')!.delete('p2');
  s.world.publishChange('Thread', 't1', 100);
  const revoked = (await event(node)) as { errors: any[]; data?: unknown };
  assert.equal(revoked.errors[0].extensions.code, 'FORBIDDEN');
  assert.equal(revoked.data ?? null, null);
  assert.deepEqual(await event(node), { complete: true });

  const unknown = await subscribe(s, NODE_UPDATED, { id: g('Widget', 'w1') });
  const notFound = (await event(unknown)) as { errors: any[] };
  assert.equal(notFound.errors[0].extensions.code, 'NOT_FOUND');
  // p2 may not see d2, so its thread is hidden: the same answer as an unknown one
  for (const text of [NODE_UPDATED, EDGE_ADDED]) {
    const hidden = await subscribe(s, text, text === NODE_UPDATED ? { id: g('Thread', 't2') } : { threadId: g('Thread', 't2') }, 'p2');
    assert.equal(((await event(hidden)) as { errors: any[] }).errors[0].extensions.code, 'NOT_FOUND');
  }
  obs(`cursor beyond the backlog limit -> ${reset.errors[0].extensions.code}, no data, then complete; revoked -> ${revoked.errors[0].extensions.code}, no data, then complete; unknown or hidden at the start -> ${notFound.errors[0].extensions.code}`);
  await settle();
  assert.equal(s.world.activeListeners(), 0);
});

await check('signal reset: node and edge-added boundaries repair themselves by reading', async (obs) => {
  const s = createServingGateway();
  const sub = await subscribe(s, NODE_UPDATED, { id: g('Thread', 't1') });
  await event(sub);
  await settle();
  s.world.db.threads.get('t1')!.revision = 50;
  s.world.publishChange('Thread', 't1', 50, true);
  const next = (await event(sub)) as { data: any };
  assert.equal(next.data.nodeUpdated.node.revision, 50);
  // an edge written while signals were lost is found by the read that the reset triggers
  const edges = await subscribe(s, EDGE_ADDED, { threadId: g('Thread', 't1'), after: cursorOf('m3') });
  await settle();
  s.world.db.messages.set('m4', { id: 'm4', threadId: 't1', authorId: 'p2', body: 'Unsignalled', revision: 51 });
  assert.deepEqual(await event(edges, 100), { timeout: true });
  s.world.publishChange('Thread', 't1', 51, true);
  const edge = (await event(edges)) as { data: any };
  assert.equal(edge.data.threadMessageEdgeAdded.node.body, 'Unsignalled');
  obs(`node: revision ${next.data.nodeUpdated.node.revision} after the reset; edges: the unsignalled message arrives after the reset`);
  await sub.close();
  await edges.close();
});

await check('burst: many signals for one boundary are latched into few events, and the last shows the latest state', async (obs) => {
  const s = createServingGateway();
  const sub = await subscribe(s, NODE_UPDATED, { id: g('Thread', 't1') });
  await event(sub);
  await settle();
  const thread = s.world.db.threads.get('t1')!;
  for (let revision = 10; revision < 30; revision++) {
    thread.revision = revision;
    s.world.publishChange('Thread', 't1', revision);
  }
  const seen: number[] = [];
  for (let next = await event(sub, 300); 'data' in next; next = await event(sub, 300)) seen.push((next as { data: any }).data.nodeUpdated.node.revision);
  assert.ok(seen.length >= 1 && seen.length < 20, `events: ${seen.length}`);
  assert.equal(seen.at(-1), 29);
  assert.deepEqual(seen, [...seen].sort((a, b) => a - b));
  obs(`20 signals -> ${seen.length} event(s); revisions seen: ${seen.join(', ')}`);
  await sub.close();
});

await check('owner outage during an event: the subscription ends with an error instead of skipping the change', async (obs) => {
  const s = createServingGateway();
  const sub = await subscribe(s, NODE_UPDATED, { id: g('Thread', 't1') });
  await event(sub);
  await settle();
  s.world.owners.conversations.threadsGetMany = async () => {
    throw new Error('conversations owner is down');
  };
  s.world.publishChange('Thread', 't1', 40);
  const failed = (await event(sub)) as { errors?: any[]; data?: any };
  assert.ok(failed.errors?.length);
  assert.equal(failed.data ?? null, null);
  assert.deepEqual(await event(sub), { complete: true });
  await settle();
  assert.equal(s.world.activeListeners(), 0);
  obs(`event -> error "${failed.errors![0].message}", then complete; no listener left`);
});

await check('cancellation: a client that disconnects aborts the request signal held in the context', async (obs) => {
  const s = createServingGateway();
  let release!: () => void;
  const reached = new Promise<void>((resolve) => {
    s.world.hooks.beforeDocumentsRead = () => {
      resolve();
      return new Promise<void>((r) => (release = r));
    };
  });
  const controller = new AbortController();
  const pending = (s.gateway as unknown as { fetch: typeof fetch })
    .fetch('http://edge.local/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-principal': 'p1' },
      body: JSON.stringify({ query: `query($id: ID!) { document(id: $id) { title } }`, variables: { id: g('Document', 'd1') } }),
      signal: controller.signal,
    })
    .catch((error: Error) => error);
  await reached;
  const before = s.contexts[0]!.signal?.aborted;
  controller.abort();
  await settle();
  const after = s.contexts[0]!.signal?.aborted;
  release();
  await pending;
  obs(`context.signal.aborted before the client aborts: ${before}; after: ${after}`);
  assert.equal(before, false);
  assert.equal(after, true);
});

// ------------------------------------------------------------------ operations
await check('persisted operations: a known document runs by id, an arbitrary document is refused', async (obs) => {
  const store: Record<string, string> = { screen: SCREEN, threadUpdated: NODE_UPDATED };
  const s = createServingGateway({
    gatewayOptions: { persistedDocuments: { getPersistedOperation: (id: string) => store[id] ?? null, allowArbitraryDocuments: false } },
  });
  const byId = await request(s, { extensions: { persistedQuery: { version: 1, sha256Hash: 'screen' } }, variables: { id: g('Document', 'd1') } });
  assert.equal(byId.body.data.document.title, 'Quarterly plan');
  const arbitrary = await request(s, { query: `{ viewer { id } }` });
  assert.equal(arbitrary.body.data, undefined);
  const unknown = await request(s, { extensions: { persistedQuery: { version: 1, sha256Hash: 'nope' } } });
  assert.equal(unknown.body.data, undefined);
  obs(`by id: ${byId.status}; arbitrary document: ${arbitrary.status} "${arbitrary.body.errors![0].message}"; unknown id: ${unknown.status} "${unknown.body.errors![0].message}"`);
});

await check('persisted operations: a subscription runs by id, and a client-chosen id field can be read', async (obs) => {
  const store: Record<string, string> = { edges: EDGE_ADDED, screen: SCREEN };
  const s = createServingGateway({
    gatewayOptions: {
      persistedDocuments: {
        getPersistedOperation: (id: string) => store[id] ?? null,
        allowArbitraryDocuments: false,
        // Relay's guide sends the id as a top-level doc_id. The client could also use the default shape.
        extractPersistedOperationId: (params: { doc_id?: string; extensions?: { persistedQuery?: { sha256Hash?: string } } }) =>
          params.doc_id ?? params.extensions?.persistedQuery?.sha256Hash ?? null,
      },
    },
  });
  const response = await (s.gateway as unknown as { fetch: typeof fetch }).fetch('http://edge.local/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'text/event-stream', 'x-principal': 'p1' },
    body: JSON.stringify({ extensions: { persistedQuery: { version: 1, sha256Hash: 'edges' } }, variables: { threadId: g('Thread', 't1'), after: cursorOf('m2') } }),
  });
  const reader = response.body!.getReader();
  let text = '';
  for (let i = 0; i < 20 && !text.includes('Third'); i++) {
    const chunk = await reader.read();
    if (chunk.done) break;
    text += new TextDecoder().decode(chunk.value);
  }
  await reader.cancel();
  const byDocId = await request(s, { doc_id: 'screen', variables: { id: g('Document', 'd1') } } as never);
  obs(`subscription by id delivered its first edge; doc_id request -> ${byDocId.body.data ? 'ran' : `refused: "${byDocId.body.errors?.[0]?.message}"`}`);
  assert.ok(text.includes('Third'));
  assert.equal(byDocId.body.data?.document.title, 'Quarterly plan');
});

await check('error masking: with masking on, an owner failure reaches the client without the owner message', async (obs) => {
  const s = createServingGateway({ gatewayOptions: { maskedErrors: true } });
  s.world.owners.documents.getMany = async () => {
    throw new Error('connect ECONNREFUSED 10.0.0.7:8443 (documents owner)');
  };
  const r = await query(s, `query($id: ID!) { document(id: $id) { title } }`, { id: g('Document', 'd1') });
  assert.equal(r.data.document, null);
  assert.ok(!JSON.stringify(r).includes('ECONNREFUSED'));
  const coded = await query(s, `{ node(id: "!!!") { id } }`);
  obs(`owner failure -> "${r.errors![0].message}"; a deliberate GraphQLError keeps its code: ${coded.errors![0].extensions?.code}`);
  assert.equal(coded.errors![0].extensions.code, 'BAD_USER_INPUT');
});

await check('plan artifact: the query-planner handler yields a plan per operation and still executes locally', async (obs) => {
  const plans: any[] = [];
  const s = createServingGateway({
    gatewayOptions: { unifiedGraphHandler },
    plugins: [useQueryPlan({ onQueryPlan: (plan) => void plans.push(plan) })],
  });
  const planned = await query(s, SCREEN, { id: g('Document', 'd1') });
  const stitched = await query(createServingGateway(), SCREEN, { id: g('Document', 'd1') });
  assert.deepEqual(planned, stitched);
  assert.equal(plans.length, 1);
  const services: string[] = [];
  JSON.stringify(plans[0], (key, value) => (key === 'serviceName' && services.push(value), value));
  assert.ok(s.calls.every((c) => c.serving === s.contexts[0]));
  assert.deepEqual([...new Set(services)].sort(), ['conversations', 'directory', 'documents']);
  obs(`plan root: ${plans[0].kind}; fetches by subgraph, in plan order: ${services.join(' -> ')}`);
  obs(`executed locally: ${subgraphsCalled(s).join(' -> ')}`);
});

await check('planner handler: a subscription runs and each event is completed across subgraphs, but useQueryPlan reports no plan for it', async (obs) => {
  const plans: any[] = [];
  const s = createServingGateway({
    gatewayOptions: { unifiedGraphHandler },
    plugins: [useQueryPlan({ onQueryPlan: (plan) => void plans.push(plan) })],
  });
  const sub = await subscribe(s, EDGE_ADDED, { threadId: g('Thread', 't1'), after: cursorOf('m2') });
  const first = (await event(sub)) as { data: any };
  assert.equal(first.data.threadMessageEdgeAdded.node.body, 'Third');
  assert.equal(first.data.threadMessageEdgeAdded.node.author.displayName, 'Ada');
  await settle();
  await query(createServingGateway({ world: s.world }), POST, { requestId: 'r-40', threadId: g('Thread', 't1'), body: 'Live' }, 'p2');
  const live = (await event(sub)) as { data: any };
  assert.equal(live.data.threadMessageEdgeAdded.node.author.displayName, 'Grace');
  // useQueryPlan hooks execution, not subscription, so its callback never fires here
  assert.equal(plans.length, 0);
  obs(`backlog event: ${first.data.threadMessageEdgeAdded.node.body} by ${first.data.threadMessageEdgeAdded.node.author.displayName}; live event: ${live.data.threadMessageEdgeAdded.node.body} by ${live.data.threadMessageEdgeAdded.node.author.displayName}; plans reported: ${plans.length}`);
  await sub.close();
});

// ------------------------------------------------------------------ the worked screen
await check('worked screen: a discussion on a document, from query to mutation to subscription, with its failures', async (obs) => {
  const s = createServingGateway();
  const threadId = g('Thread', 't1');
  // 1. One query renders the screen across three owners.
  const screen = (await query(s, SCREEN, { id: g('Document', 'd1') }, 'p2')).data;
  const page = screen.document.discussion.messages;
  assert.equal(page.edges.length, 3);
  obs(`1 query: "${screen.document.title}", thread ${screen.document.discussion.id}, ${page.edges.length} messages, endCursor ${page.pageInfo.endCursor}, visibleAsOf ${page.visibleAsOf.scope}:${page.visibleAsOf.sequence}`);
  // 2. After applying the response, subscribe to the two live boundaries.
  const edges = await subscribe(s, EDGE_ADDED, { threadId, after: page.pageInfo.endCursor }, 'p2');
  const node = await subscribe(s, NODE_UPDATED, { id: threadId }, 'p2');
  const snapshot = (await event(node)) as { data: any };
  assert.equal(snapshot.data.nodeUpdated.node.revision, 3);
  assert.deepEqual(await event(edges, 200), { timeout: true });
  obs(`2 subscribe: thread snapshot at revision ${snapshot.data.nodeUpdated.node.revision}; no backlog of edges after the cursor`);
  // 3. The member posts, and waits for the edge at or past the mutation's position.
  const posted = (await query(s, POST, { requestId: 'screen-1', threadId, body: 'On it' }, 'p2')).data.postMessage;
  assert.equal(posted.__typename, 'MutationPostMessageSuccess');
  const own = ((await event(edges)) as { data: any }).data.threadMessageEdgeAdded;
  assert.equal(own.node.id, posted.data.message.id);
  assert.ok(own.visibleAsOf.sequence >= posted.data.visibleAsOf.sequence);
  const updated = ((await event(node)) as { data: any }).data.nodeUpdated;
  obs(`3 mutation: accepted, visibleAsOf ${posted.data.visibleAsOf.scope}:${posted.data.visibleAsOf.sequence}; edge event for the same message at ${own.visibleAsOf.sequence}; thread event at revision ${updated.node.revision}`);
  // 4. Another member posts.
  await query(s, POST, { requestId: 'other-1', threadId, body: 'Thanks' }, 'p1');
  const other = ((await event(edges)) as { data: any }).data.threadMessageEdgeAdded;
  assert.equal(other.node.author.displayName, 'Ada');
  await event(node);
  obs(`4 another member: edge "${other.node.body}" by ${other.node.author.displayName}`);
  // 7 (done here, while access holds). The response to a post is lost: the client sends the same requestId again.
  const first = (await query(s, POST, { requestId: 'screen-2', threadId, body: 'Did this arrive?' }, 'p2')).data.postMessage.data;
  const again = (await query(s, POST, { requestId: 'screen-2', threadId, body: 'Did this arrive?' }, 'p2')).data.postMessage.data;
  assert.equal(again.replayed, true);
  assert.equal(again.message.id, first.message.id);
  assert.equal(s.world.calls.filter((c) => c === 'conversations.postMessage(screen-2)').length, 2);
  await event(edges);
  await event(node);
  assert.deepEqual(await event(edges, 200), { timeout: true });
  obs(`7 lost response: the same requestId again -> replayed=${again.replayed}, the same message ${again.message.id}, and one edge event, not two`);
  // 6. The owner's signal stream resets.
  s.world.publishChange('Thread', 't1', 90, true);
  const afterReset = ((await event(node)) as { data: any }).data.nodeUpdated;
  assert.deepEqual(await event(edges, 200), { timeout: true }); // nothing was missed, so nothing is sent
  // The client was away long enough that its cursor is too far behind to replay.
  await edges.close();
  s.world.backlogLimit = 2;
  const stale = await subscribe(s, EDGE_ADDED, { threadId, after: page.pageInfo.endCursor }, 'p2');
  const reset = (await event(stale)) as { errors: any[] };
  assert.equal(reset.errors[0].extensions.code, 'RESYNC_REQUIRED');
  const refetched = (await query(s, SCREEN, { id: g('Document', 'd1') }, 'p2')).data.document.discussion.messages;
  const resubscribed = await subscribe(s, EDGE_ADDED, { threadId, after: refetched.pageInfo.endCursor }, 'p2');
  assert.equal(refetched.edges.length, 6);
  obs(`6 reset: both subscriptions read again (thread at revision ${afterReset.node.revision}, no missed edges); a cursor ${refetched.edges.length - 3} edges behind a limit of 2 ends with ${reset.errors[0].extensions.code}, and the client refetches ${refetched.edges.length} messages and resubscribes`);
  // 5. The member's access is revoked. The next event ends both subscriptions.
  await settle(); // let the new subscription attach while access still holds
  s.world.db.viewers.get('d1')!.delete('p2');
  s.world.publishChange('Thread', 't1', 91);
  const endedNode = (await event(node)) as { errors: any[]; data?: unknown };
  const endedEdges = (await event(resubscribed)) as { errors: any[]; data?: unknown };
  assert.equal(endedNode.errors[0].extensions.code, 'FORBIDDEN');
  assert.equal(endedEdges.errors[0].extensions.code, 'FORBIDDEN');
  assert.equal(endedNode.data ?? null, null);
  assert.equal(endedEdges.data ?? null, null);
  assert.equal((await query(s, SCREEN, { id: g('Document', 'd1') }, 'p2')).data.document, null);
  obs(`5 revoked: both subscriptions end with ${endedNode.errors[0].extensions.code} and no data; the query now returns document: null`);
  await settle();
  assert.equal(s.world.activeListeners(), 0);
});

console.log(
  [
    `serving-harness, ${new Date().toISOString().slice(0, 10)}, bun ${Bun.version}`,
    ...['@graphql-hive/gateway-runtime', '@graphql-hive/router-runtime', '@graphql-mesh/transport-common', '@theguild/federation-composition', '@pothos/core', '@pothos/plugin-federation', '@pothos/plugin-relay', '@pothos/plugin-dataloader', '@pothos/plugin-errors', '@apollo/subgraph', 'graphql-yoga', 'graphql'].map(
      (name) => `  ${name} ${version(name)}`,
    ),
    '',
    ...results,
    '',
    failed ? `${failed} check(s) failed` : `all ${results.filter((line) => line.startsWith('PASS')).length} checks passed`,
  ].join('\n'),
);
process.exit(failed ? 1 : 0);
