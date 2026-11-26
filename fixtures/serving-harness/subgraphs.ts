// Four logical subgraphs: directory, documents, conversations, and the node hub.
// A subgraph adapts one owner. It never imports another subgraph.
import { GraphQLError } from 'graphql';
import {
  createSubgraphBuilder,
  cursorOf,
  decodeGlobalID,
  encodeGlobalID,
  idOfCursor,
  type DocumentRow,
  type GatewayContext,
  InvalidCursor,
  type MessageRow,
  type PrincipalRow,
  type SubgraphManifest,
  type ThreadRow,
} from './runtime';

// The harness runs under Bun and is not type-checked: Pothos key selections are passed loosely.
const idKey = (b: any) => b.selection('id') as never;
const mark = (context: GatewayContext, subgraph: string) => context.serving.seenBy.add(subgraph);

// ---------------------------------------------------------------- directory
export function directorySubgraph() {
  const b = createSubgraphBuilder();
  const loadPrincipal = (context: GatewayContext, localId: string) => {
    mark(context, 'directory');
    const { world, scope } = context.serving;
    return scope.loaders.get<PrincipalRow>('directory.principalsGetMany', world.owners.directory.principalsGetMany).load(localId);
  };
  const Principal = b.objectRef<PrincipalRow>('Principal');
  b.node(Principal, {
    id: { resolve: (p) => p.id },
    fields: (t) => ({ displayName: t.exposeString('displayName', { nullable: false }) }),
  });
  b.asEntity(Principal, {
    key: idKey(b),
    resolveReference: (ref: { id: string }, context: GatewayContext) => loadPrincipal(context, decodeGlobalID(ref.id).id),
  });
  b.queryField('viewer', (t) =>
    t.field({
      type: Principal,
      nullable: true,
      resolve: (_root, _args, context) =>
        context.serving.principalId ? loadPrincipal(context, context.serving.principalId) : null,
    }),
  );
  const manifest: SubgraphManifest = { name: 'directory', adapts: ['directory'], nodes: { Principal: loadPrincipal }, extends: [] };
  return { manifest, schema: b.toSubGraphSchema({}) };
}

// ---------------------------------------------------------------- documents
export function documentsSubgraph() {
  const b = createSubgraphBuilder();
  // Authorize, then fetch. Both go through the request's shared batcher and loaders.
  const loadDocument = async (context: GatewayContext, localId: string) => {
    mark(context, 'documents');
    const { world, scope, principalId } = context.serving;
    const allowed = await scope.authorization.check(principalId, 'can_view', encodeGlobalID('Document', localId));
    if (!allowed) return null; // hidden and missing look the same to the caller
    return scope.loaders.get<DocumentRow>('documents.getMany', world.owners.documents.getMany).load(localId);
  };
  const Document = b.objectRef<DocumentRow>('Document');
  b.node(Document, {
    id: { resolve: (d) => d.id },
    fields: (t) => ({
      title: t.exposeString('title', { nullable: false }),
      revision: t.exposeInt('revision', { nullable: false }),
    }),
  });
  b.asEntity(Document, {
    key: idKey(b),
    resolveReference: (ref: { id: string }, context: GatewayContext) => loadDocument(context, decodeGlobalID(ref.id).id),
  });
  b.queryField('document', (t) =>
    t.field({
      type: Document,
      nullable: true,
      args: { id: t.arg.globalID({ required: true }) },
      resolve: (_root, args, context) => loadDocument(context, args.id.id),
    }),
  );
  const manifest: SubgraphManifest = { name: 'documents', adapts: ['documents'], nodes: { Document: loadDocument }, extends: [] };
  return { manifest, schema: b.toSubGraphSchema({}) };
}

// ---------------------------------------------------------------- conversations
export function conversationsSubgraph() {
  const b = createSubgraphBuilder();
  const loadThread = async (context: GatewayContext, localId: string) => {
    mark(context, 'conversations');
    const { world, scope, principalId } = context.serving;
    if (!(await scope.authorization.check(principalId, 'can_view', encodeGlobalID('Thread', localId)))) return null;
    return scope.loaders.get<ThreadRow>('conversations.threadsGetMany', world.owners.conversations.threadsGetMany).load(localId);
  };
  const loadMessage = (context: GatewayContext, localId: string) => {
    mark(context, 'conversations');
    const { world, scope } = context.serving;
    return scope.loaders.get<MessageRow>('conversations.messagesGetMany', world.owners.conversations.messagesGetMany).load(localId);
  };
  type EdgePage = { rows: MessageRow[]; hasNextPage: boolean; asOf: number };
  const page = async (context: GatewayContext, threadId: string, after: string | null, first: number): Promise<EdgePage> => {
    mark(context, 'conversations');
    try {
      const { rows, asOf } = await context.serving.world.owners.conversations.messagesByThread(threadId, after, first + 1);
      return { rows: rows.slice(0, first), hasNextPage: rows.length > first, asOf };
    } catch (error) {
      // Map the owner's failure to a public code here, where the subgraph meets the owner.
      if (error instanceof InvalidCursor) throw new GraphQLError('Invalid cursor', { extensions: { code: 'BAD_USER_INPUT' } });
      throw error;
    }
  };

  const Thread = b.objectRef<ThreadRow>('Thread');
  const Message = b.objectRef<MessageRow>('Message');
  // References to entities that another subgraph owns: an id, and nothing else.
  const Principal = b.externalRef('Principal', idKey(b)).implement({
    externalFields: (t) => ({ id: t.id({ nullable: false }) }),
  });
  const Document = b
    .externalRef('Document', idKey(b), (ref: { id: string }) => ref)
    .implement({
      externalFields: (t) => ({ id: t.id({ nullable: false }) }),
      fields: (t) => ({
        discussion: t.field({
          type: Thread,
          nullable: true,
          resolve: async (document: { id: string }, _args, context) => {
            mark(context, 'conversations');
            const { world, scope } = context.serving;
            const thread = await scope.loaders
              .get<ThreadRow>('conversations.threadByDocumentMany', world.owners.conversations.threadByDocumentMany)
              .load(decodeGlobalID(document.id).id);
            return thread && (await loadThread(context, thread.id));
          },
        }),
      }),
    });

  b.node(Message, {
    id: { resolve: (m) => m.id },
    fields: (t) => ({
      body: t.exposeString('body', { nullable: false }),
      revision: t.exposeInt('revision', { nullable: false }),
      author: t.field({ type: Principal, resolve: (m) => ({ id: encodeGlobalID('Principal', m.authorId) }) }),
      // A capability field: one queued check per object, sent as one batch.
      viewerCanEdit: t.boolean({
        nullable: false,
        resolve: (m, _args, context) =>
          context.serving.scope.authorization.check(context.serving.principalId, 'can_edit', encodeGlobalID('Message', m.id)),
      }),
    }),
  });
  b.asEntity(Message, {
    key: idKey(b),
    resolveReference: (ref: { id: string }, context: GatewayContext) => loadMessage(context, decodeGlobalID(ref.id).id),
  });
  b.node(Thread, {
    id: { resolve: (thread) => thread.id },
    fields: (t) => ({
      revision: t.exposeInt('revision', { nullable: false }),
      closed: t.exposeBoolean('closed', { nullable: false }),
      document: t.field({ type: Document, resolve: (thread) => ({ id: encodeGlobalID('Document', thread.documentId) }) }),
      messages: t.connection(
        {
          type: Message,
          nullable: false,
          resolve: async (thread, args, context) => {
            const { rows, hasNextPage, asOf } = await page(context, thread.id, args.after ? idOfCursor(args.after) : null, args.first ?? 20);
            return {
              asOf,
              edges: rows.map((m) => ({ cursor: cursorOf(m.id), node: m })),
              pageInfo: {
                hasNextPage,
                hasPreviousPage: false,
                startCursor: rows[0] ? cursorOf(rows[0].id) : null,
                endCursor: rows.at(-1) ? cursorOf(rows.at(-1)!.id) : null,
              },
            };
          },
        },
        {
          // the owner position the page was read at
          fields: (c) => ({
            visibleAsOf: c.field({
              type: b.ReadPosition,
              nullable: false,
              resolve: (connection) => ({ scope: 'conversations', sequence: (connection as unknown as { asOf: number }).asOf }),
            }),
          }),
        },
      ),
    }),
  });
  b.asEntity(Thread, {
    key: idKey(b),
    resolveReference: (ref: { id: string }, context: GatewayContext) => loadThread(context, decodeGlobalID(ref.id).id),
  });

  // ---- mutation: one owner command. Disposition is reported apart from read visibility.
  class ThreadClosed extends Error {}
  class ThreadNotFound extends Error {}
  const DomainError = b.MutationRejection;
  b.objectType(ThreadClosed, { name: 'ThreadClosed', interfaces: [DomainError], isTypeOf: (v) => v instanceof ThreadClosed });
  b.objectType(ThreadNotFound, { name: 'ThreadNotFound', interfaces: [DomainError], isTypeOf: (v) => v instanceof ThreadNotFound });
  type Accepted = { messageId: string; threadId: string; revision: number; replayed: boolean };
  const PostMessageAccepted = b.objectRef<Accepted>('PostMessageAccepted').implement({
    fields: (t) => ({
      replayed: t.exposeBoolean('replayed', { nullable: false }),
      message: t.field({ type: Message, nullable: true, resolve: (p, _args, context) => loadMessage(context, p.messageId) }),
      thread: t.field({ type: Thread, nullable: true, resolve: (p, _args, context) => loadThread(context, p.threadId) }),
      visibleAsOf: t.field({ type: b.ReadPosition, nullable: false, resolve: (p) => ({ scope: 'conversations', sequence: p.revision }) }),
    }),
  });
  b.mutationType({});
  b.mutationField('postMessage', (t) =>
    t.field({
      type: PostMessageAccepted,
      nullable: false,
      errors: { types: [ThreadClosed, ThreadNotFound] },
      args: {
        requestId: t.arg.string({ required: true }),
        threadId: t.arg.globalID({ required: true }),
        body: t.arg.string({ required: true }),
      },
      resolve: async (_root, args, context) => {
        mark(context, 'conversations');
        const { world, scope, principalId } = context.serving;
        if (!principalId) throw new GraphQLError('Sign in first', { extensions: { code: 'UNAUTHENTICATED' } });
        // A mutation always gets a fresh authorization check.
        if (!(await scope.authorization.check(principalId, 'can_reply', encodeGlobalID('Thread', args.threadId.id))))
          throw new ThreadNotFound('No such thread');
        const outcome = await world.owners.conversations.postMessage({
          requestId: args.requestId,
          threadId: args.threadId.id,
          authorId: principalId,
          body: args.body,
        });
        if (outcome.kind === 'conflict')
          throw new GraphQLError('This requestId was used for a different request', { extensions: { code: 'REQUEST_ID_CONFLICT' } });
        if (outcome.kind === 'rejected')
          throw outcome.reason === 'THREAD_CLOSED' ? new ThreadClosed('The thread is closed') : new ThreadNotFound('No such thread');
        return { messageId: outcome.messageId, threadId: args.threadId.id, revision: outcome.revision, replayed: outcome.replayed };
      },
    }),
  );

  // ---- connection subscription: owned by the subgraph that owns the connection.
  type EdgeEvent = { row: MessageRow; asOf: number };
  const EdgeAdded = b.objectRef<EdgeEvent>('ThreadMessageEdgeAdded').implement({
    fields: (t) => ({
      cursor: t.string({ nullable: false, resolve: (e) => cursorOf(e.row.id) }),
      node: t.field({ type: Message, nullable: false, resolve: (e) => e.row }),
      visibleAsOf: t.field({ type: b.ReadPosition, nullable: false, resolve: (e) => ({ scope: 'conversations', sequence: e.asOf }) }),
    }),
  });
  b.subscriptionType({});
  b.subscriptionField('threadMessageEdgeAdded', (t) =>
    t.field({
      type: EdgeAdded,
      nullable: false,
      args: { threadId: t.arg.globalID({ required: true }), after: t.arg.string() },
      subscribe: async function* (_root, args, context): AsyncGenerator<EdgeEvent> {
        mark(context, 'conversations');
        const { world } = context.serving;
        const threadId = args.threadId.id;
        // 1. Attach to the signals. 2. Read. A change between the two cannot be missed.
        const attachment = world.attach(encodeGlobalID('Thread', threadId), context.serving.signal);
        world.hooks.afterAttach?.();
        try {
          if (!(await loadThread(context, threadId)))
            throw new GraphQLError('Not found', { extensions: { code: 'NOT_FOUND' } });
          let last = args.after ? idOfCursor(args.after) : null;
          // A cursor too far behind is not replayed edge by edge. The client refetches instead.
          if ((await page(context, threadId, last, world.backlogLimit)).hasNextPage)
            throw new GraphQLError('Refetch and resubscribe', { extensions: { code: 'RESYNC_REQUIRED' } });
          while (true) {
            // A signal carries no data. Read every edge after the last one emitted.
            let more = true;
            while (more) {
              const { rows, hasNextPage, asOf } = await page(context, threadId, last, 50);
              for (const row of rows) {
                context.serving.beginScope(); // each event is a new read
                last = row.id;
                yield { row, asOf };
              }
              more = hasNextPage;
            }
            const signal = await attachment.next();
            if (!signal) return;
            // A reset needs no special handling: the next pass reads every edge after the last one emitted.
            context.serving.beginScope();
            if (!(await loadThread(context, threadId)))
              throw new GraphQLError('Forbidden', { extensions: { code: 'FORBIDDEN' } });
          }
        } finally {
          await attachment.close();
        }
      },
      resolve: (event) => event,
    }),
  );
  const manifest: SubgraphManifest = {
    name: 'conversations',
    adapts: ['conversations'],
    nodes: { Thread: loadThread, Message: loadMessage },
    extends: ['Document', 'Principal'],
  };
  return { manifest, schema: b.toSubGraphSchema({}) };
}

// ---------------------------------------------------------------- node hub
// Generated from the manifests. It adapts no owner and holds no domain knowledge.
export function nodeHubSubgraph(manifests: SubgraphManifest[], opts: { confirmWithOwner?: boolean; lazyAttach?: boolean } = {}) {
  const confirmWithOwner = opts.confirmWithOwner ?? true;
  const b = createSubgraphBuilder();
  const Node = b.nodeInterfaceRef();
  const owners = new Map(manifests.flatMap((m) => Object.entries(m.nodes)));
  // One id-only stub per Node type. The key is declared unresolvable here: the owner resolves it.
  for (const typename of owners.keys()) {
    b.externalRef(typename, b.keyDirective(b.selection<{ id: string }>('id'), false)).implement({
      interfaces: [Node],
      externalFields: (t: any) => ({ id: t.id({ nullable: false }) }),
      isTypeOf: (value: unknown) => (value as { __typename?: string })?.__typename === typename,
    } as never);
  }
  type Ref = { __typename: string; id: string };
  /** Decode the type, then ask the owner's own loader whether this caller may have the object. */
  const toRef = async (context: GatewayContext, globalID: string): Promise<Ref | null> => {
    mark(context, 'node');
    const { typename, id } = decodeGlobalID(globalID);
    const load = owners.get(typename);
    if (!load) return null; // an unknown type is a missing object, never a guess
    if (confirmWithOwner && !(await load(context, id))) return null;
    return { __typename: typename, id: globalID };
  };
  b.queryField('node', (t) =>
    t.field({
      type: Node,
      nullable: true,
      args: { id: t.arg.id({ required: true }) },
      resolve: (_root, args, context) => toRef(context, String(args.id)) as never,
    }),
  );
  b.queryField('nodes', (t) =>
    t.field({
      type: [Node],
      nullable: { list: false, items: true },
      args: { ids: t.arg.idList({ required: true }) },
      // One promise per ID, not one for the list: a failing owner then fails only its own nodes.
      resolve: (_root, args, context) => args.ids.map((id) => toRef(context, String(id))) as never,
    }),
  );
  type Update = { ref: Ref; visibleAsOf: { scope: string; sequence: number } | null };
  const NodeUpdate = b.objectRef<Update>('NodeUpdate').implement({
    fields: (t) => ({
      node: t.field({ type: Node, nullable: false, resolve: (u) => u.ref as never }),
      // The position the change signal announced. Null on the attach snapshot, which no signal announced.
      visibleAsOf: t.field({ type: b.ReadPosition, nullable: true, resolve: (u) => u.visibleAsOf }),
    }),
  });
  b.subscriptionType({});
  b.subscriptionField('nodeUpdated', (t) =>
    t.field({
      type: NodeUpdate,
      nullable: false,
      args: { id: t.arg.id({ required: true }) },
      subscribe: async function* (_root, args, context): AsyncGenerator<Update> {
        const { world } = context.serving;
        const globalID = String(args.id);
        if (opts.lazyAttach) {
          // The defect: the iterator exists, but nothing listens until its first next().
          const iterator = world.attachLazily(globalID);
          world.hooks.afterAttach?.();
          const first = await toRef(context, globalID);
          if (!first) throw new GraphQLError('Not found', { extensions: { code: 'NOT_FOUND' } });
          try {
            yield { ref: first, visibleAsOf: null };
            while (true) {
              const result = await iterator.next();
              if (result.done) return;
              yield { ref: first, visibleAsOf: { scope: result.value.owner, sequence: result.value.ownerRevision } };
            }
          } finally {
            await iterator.return?.();
          }
        }
        // 1. Attach. 2. Read and emit the snapshot. The order matters: a read made before the
        //    attach would be cached, and a change in between would be neither read nor signalled.
        const attachment = world.attach(globalID, context.serving.signal);
        world.hooks.afterAttach?.();
        try {
          const first = await toRef(context, globalID);
          if (!first) throw new GraphQLError('Not found', { extensions: { code: 'NOT_FOUND' } });
          yield { ref: first, visibleAsOf: null };
          while (true) {
            const signal = await attachment.next();
            if (!signal) return;
            context.serving.beginScope(); // a new event must not read the previous event's cache
            const ref = await toRef(context, globalID);
            if (!ref) throw new GraphQLError('Forbidden', { extensions: { code: 'FORBIDDEN' } });
            // After a reset the snapshot is still correct: a node event is a full re-read.
            yield { ref, visibleAsOf: { scope: signal.owner, sequence: signal.ownerRevision } };
          }
        } finally {
          await attachment.close();
        }
      },
      resolve: (update) => update,
    }),
  );
  const manifest: SubgraphManifest = { name: 'node', adapts: [], nodes: {}, extends: [...owners.keys()] };
  return { manifest, schema: b.toSubGraphSchema({}) };
}
