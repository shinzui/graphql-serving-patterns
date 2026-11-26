// Shared serving runtime for the harness: global IDs, fake GraphQL-agnostic owner
// services, the request context, change signals, and the per-subgraph builder factory.
// Everything here is illustrative. It exists to make the catalog's claims observable.
import SchemaBuilder from '@pothos/core';
import DataloaderPlugin from '@pothos/plugin-dataloader';
import DirectivesPlugin from '@pothos/plugin-directives';
import ErrorsPlugin from '@pothos/plugin-errors';
import FederationPlugin from '@pothos/plugin-federation';
import RelayPlugin from '@pothos/plugin-relay';
import DataLoader from 'dataloader';
import { GraphQLError } from 'graphql';
import { createPubSub } from 'graphql-yoga';

// ---------------------------------------------------------------- global IDs
// An opaque encoding of a typed reference "<Typename>:<localId>". One codec for every subgraph.
export function encodeGlobalID(typename: string, id: string | number | bigint) {
  return Buffer.from(`${typename}:${id}`).toString('base64url');
}
export function decodeGlobalID(globalID: string) {
  const decoded = Buffer.from(globalID, 'base64url').toString();
  const i = decoded.indexOf(':');
  if (i <= 0) throw new GraphQLError('Malformed ID', { extensions: { code: 'BAD_USER_INPUT' } });
  return { typename: decoded.slice(0, i), id: decoded.slice(i + 1) };
}
export const cursorOf = (id: string) => Buffer.from(id).toString('base64url');
export const idOfCursor = (cursor: string) => Buffer.from(cursor, 'base64url').toString();

// ---------------------------------------------------------------- owner services
// Three owners that know nothing about GraphQL. Every call is recorded, and every read
// returns a copy, as a network client would.
export type DocumentRow = { id: string; title: string; revision: number };
export type ThreadRow = { id: string; documentId: string; closed: boolean; revision: number };
export type MessageRow = { id: string; threadId: string; authorId: string; body: string; revision: number };
export type PrincipalRow = { id: string; displayName: string };

export function createWorld(options: { scopePerEvent?: boolean; backlogLimit?: number } = {}) {
  const calls: string[] = [];
  /** Harness-only hooks, to place a write at an exact point of a read. */
  const hooks: { afterAttach?: () => void; beforeDocumentsRead?: () => Promise<void> } = {};
  const db = {
    documents: new Map<string, DocumentRow>([
      ['d1', { id: 'd1', title: 'Quarterly plan', revision: 3 }],
      ['d2', { id: 'd2', title: 'Hiring notes', revision: 1 }],
    ]),
    threads: new Map<string, ThreadRow>([
      ['t1', { id: 't1', documentId: 'd1', closed: false, revision: 3 }],
      ['t2', { id: 't2', documentId: 'd2', closed: true, revision: 1 }],
    ]),
    messages: new Map<string, MessageRow>([
      ['m1', { id: 'm1', threadId: 't1', authorId: 'p1', body: 'First', revision: 1 }],
      ['m2', { id: 'm2', threadId: 't1', authorId: 'p2', body: 'Second', revision: 2 }],
      ['m3', { id: 'm3', threadId: 't1', authorId: 'p1', body: 'Third', revision: 3 }],
    ]),
    principals: new Map<string, PrincipalRow>([
      ['p1', { id: 'p1', displayName: 'Ada' }],
      ['p2', { id: 'p2', displayName: 'Grace' }],
    ]),
    viewers: new Map<string, Set<string>>([
      ['d1', new Set(['p1', 'p2'])],
      ['d2', new Set(['p1'])],
    ]),
    /** conversations owner: request identity to recorded disposition */
    requests: new Map<string, { messageId: string; revision: number; fingerprint: string }>(),
    conversationsRevision: 3,
  };
  const copy = <T>(row: T | undefined) => (row ? { ...row } : null);
  const signals = createPubSub<{ change: [ref: string, signal: ChangeSignal] }>();
  let listeners = 0;
  const owners = {
    documents: {
      async getMany(ids: readonly string[]) {
        calls.push(`documents.getMany(${ids.join(',')})`);
        await hooks.beforeDocumentsRead?.();
        return ids.map((id) => copy(db.documents.get(id)));
      },
    },
    conversations: {
      async threadsGetMany(ids: readonly string[]) {
        calls.push(`conversations.threadsGetMany(${ids.join(',')})`);
        return ids.map((id) => copy(db.threads.get(id)));
      },
      async threadByDocumentMany(ids: readonly string[]) {
        calls.push(`conversations.threadByDocumentMany(${ids.join(',')})`);
        return ids.map((id) => copy([...db.threads.values()].find((t) => t.documentId === id)));
      },
      async messagesGetMany(ids: readonly string[]) {
        calls.push(`conversations.messagesGetMany(${ids.join(',')})`);
        return ids.map((id) => copy(db.messages.get(id)));
      },
      /** Keyset page: rows after a row ID, in order, one more than asked to detect a next page. */
      async messagesByThread(threadId: string, afterId: string | null, limit: number) {
        calls.push(`conversations.messagesByThread(${threadId},after=${afterId},limit=${limit})`);
        const all = [...db.messages.values()].filter((m) => m.threadId === threadId);
        // An owner rejects a cursor it does not recognize. It never guesses a position.
        if (afterId && !all.some((m) => m.id === afterId)) throw new InvalidCursor();
        const start = afterId ? all.findIndex((m) => m.id === afterId) + 1 : 0;
        return { rows: all.slice(start, start + limit).map((m) => ({ ...m })), asOf: db.conversationsRevision };
      },
      /** The one command this owner exposes for posting. It decides, records and reports. */
      async postMessage(input: { requestId: string; threadId: string; authorId: string; body: string }) {
        calls.push(`conversations.postMessage(${input.requestId})`);
        // A request identity names one intent. The same identity with another payload is a caller error.
        const fingerprint = JSON.stringify([input.threadId, input.authorId, input.body]);
        const earlier = db.requests.get(input.requestId);
        if (earlier && earlier.fingerprint !== fingerprint) return { kind: 'conflict' as const };
        if (earlier) return { kind: 'accepted' as const, replayed: true, messageId: earlier.messageId, revision: earlier.revision };
        const thread = db.threads.get(input.threadId);
        if (!thread) return { kind: 'rejected' as const, reason: 'THREAD_NOT_FOUND' as const };
        if (thread.closed) return { kind: 'rejected' as const, reason: 'THREAD_CLOSED' as const };
        const revision = ++db.conversationsRevision;
        const messageId = `m${db.messages.size + 1}`;
        db.messages.set(messageId, { id: messageId, threadId: thread.id, authorId: input.authorId, body: input.body, revision });
        thread.revision = revision;
        db.requests.set(input.requestId, { messageId, revision, fingerprint });
        // The owner publishes a signal only after its read model reflects the change.
        publishChange('Thread', thread.id, revision);
        return { kind: 'accepted' as const, replayed: false, messageId, revision };
      },
    },
    directory: {
      async principalsGetMany(ids: readonly string[]) {
        calls.push(`directory.principalsGetMany(${ids.join(',')})`);
        return ids.map((id) => copy(db.principals.get(id)));
      },
    },
    authorization: {
      async batchCheck(checks: { principal: string | null; permission: string; object: string }[]) {
        calls.push(`authorization.batchCheck(${checks.length})`);
        return checks.map((c) => {
          const { typename, id } = decodeGlobalID(c.object);
          const documentId =
            typename === 'Document' ? id : typename === 'Thread' ? db.threads.get(id)?.documentId : undefined;
          if (documentId === undefined) return typename !== 'Document' && typename !== 'Thread';
          return c.principal !== null && (db.viewers.get(documentId)?.has(c.principal) ?? false);
        });
      },
    },
  };
  function publishChange(typename: string, id: string, ownerRevision: number, reset = false) {
    const ref = encodeGlobalID(typename, id);
    signals.publish('change', ref, { ref, owner: 'conversations', ownerRevision, reset });
  }
  /**
   * Attach to the change signals of one boundary. The listener is registered before this
   * function returns, so a signal published right after it is not lost. Signals are latched:
   * however many arrive while the consumer is busy, the consumer sees one wake-up.
   *
   * Pass the request's abort signal. A generator that is waiting here is not at a yield, so
   * it does not see the client's return() until the wait ends. The abort ends the wait.
   */
  function attach(ref: string, abort?: AbortSignal) {
    const iterator = signals.subscribe('change', ref)[Symbol.asyncIterator]();
    let latest = null as ChangeSignal | null;
    let closed = false;
    let wake = null as (() => void) | null;
    listeners++;
    // Calling next() registers the listener. Creating the iterator alone does not.
    let pending = iterator.next();
    void (async () => {
      while (!closed) {
        const result = await pending;
        if (result.done) break;
        latest = latest?.reset ? { ...result.value, reset: true } : result.value;
        wake?.();
        pending = iterator.next();
      }
    })();
    const close = async () => {
      if (closed) return;
      closed = true;
      listeners--;
      wake?.();
      await iterator.return?.();
    };
    abort?.addEventListener('abort', () => void close(), { once: true });
    return {
      /** Resolves with the latest signal since the previous call, or null once closed. */
      async next(): Promise<ChangeSignal | null> {
        while (!latest && !closed) await new Promise<void>((resolve) => (wake = resolve));
        const signal = latest;
        latest = null;
        return signal;
      },
      close,
    };
  }
  /** The mistake this harness guards against: an iterator that is not listening yet. */
  function attachLazily(ref: string) {
    return signals.subscribe('change', ref)[Symbol.asyncIterator]();
  }
  return { calls, db, owners, hooks, publishChange, attach, attachLazily, activeListeners: () => listeners, scopePerEvent: options.scopePerEvent ?? true, backlogLimit: options.backlogLimit ?? 100 };
}
export type World = ReturnType<typeof createWorld>;
/** What an owner's client throws for a cursor the owner does not recognize. */
export class InvalidCursor extends Error {}

/** A change signal names what changed and where. It carries no data. */
export type ChangeSignal = { ref: string; owner: string; ownerRevision: number; reset: boolean };

// ---------------------------------------------------------------- request context
type Check = { principal: string | null; permission: string; object: string };
/** One batcher for every subgraph: checks queued in the same turn go out as one call. */
export class AuthorizationBatcher {
  private queue: { check: Check; resolve: (allowed: boolean) => void; reject: (error: unknown) => void }[] = [];
  flushes = 0;
  constructor(private batchCheck: (checks: Check[]) => Promise<boolean[]>) {}
  private decided = new Map<string, Promise<boolean>>();
  /** Within one read scope a decision is asked for once, whichever subgraph asks. */
  check(principal: string | null, permission: string, object: string) {
    const key = `${principal}|${permission}|${object}`;
    let decision = this.decided.get(key);
    if (!decision) {
      decision = new Promise<boolean>((resolve, reject) => {
        if (this.queue.push({ check: { principal, permission, object }, resolve, reject }) === 1)
          setImmediate(() => void this.flush());
      });
      this.decided.set(key, decision);
    }
    return decision;
  }
  private async flush() {
    const batch = this.queue;
    this.queue = [];
    this.flushes++;
    try {
      const results = await this.batchCheck(batch.map((b) => b.check));
      batch.forEach((b, i) => b.resolve(results[i] ?? false));
    } catch (error) {
      // Fail closed: an unanswered check is an error, never a permission.
      batch.forEach((b) => b.reject(error));
    }
  }
}
/** Loaders are keyed by owner operation, not by subgraph, so every subgraph shares them. */
export class LoaderRegistry {
  private loaders = new Map<string, DataLoader<string, unknown>>();
  get<V>(operation: string, batch: (ids: readonly string[]) => Promise<(V | null)[]>) {
    let loader = this.loaders.get(operation);
    if (!loader) this.loaders.set(operation, (loader = new DataLoader<string, unknown>(batch)));
    return loader as DataLoader<string, V | null>;
  }
}
/** What one read may cache. A query has one scope. A subscription has one per event. */
export type ReadScope = { loaders: LoaderRegistry; authorization: AuthorizationBatcher };
export class ServingContext {
  private static next = 0;
  readonly requestId = `req-${++ServingContext.next}`;
  scope: ReadScope;
  scopes = 0;
  /** Harness-only: which subgraphs saw this exact object. */
  readonly seenBy = new Set<string>();
  constructor(
    readonly world: World,
    readonly principalId: string | null,
    readonly signal: AbortSignal | undefined,
  ) {
    this.scope = this.beginScope();
  }
  /** Start a new read scope. A subscription calls this before it emits each event. */
  beginScope() {
    // Harness-only switch, to show what a subscription reads when it keeps one scope.
    if (this.scopes > 0 && !this.world.scopePerEvent) return this.scope;
    this.scopes++;
    return (this.scope = {
      loaders: new LoaderRegistry(),
      authorization: new AuthorizationBatcher(this.world.owners.authorization.batchCheck),
    });
  }
}
/** The gateway's context carries the serving context under one key. */
export type GatewayContext = { serving: ServingContext };

// ---------------------------------------------------------------- builder factory
/** One builder per subgraph, with the same plugins, codec and shared types everywhere. */
export function createSubgraphBuilder() {
  const builder = new SchemaBuilder<{ Context: GatewayContext }>({
    plugins: [ErrorsPlugin, DataloaderPlugin, RelayPlugin, DirectivesPlugin, FederationPlugin],
    relay: {
      encodeGlobalID,
      decodeGlobalID,
      // The relay plugin's own node and nodes fields are off in every subgraph.
      // The node hub defines them by hand.
      nodeQueryOptions: false,
      nodesQueryOptions: false,
      pageInfoTypeOptions: { shareable: true } as never,
    },
  });
  builder.queryType({});
  // A shared value type: one definition, emitted identically by every subgraph that uses it.
  const ReadPosition = builder.objectRef<ReadPosition>('ReadPosition').implement({
    shareable: true,
    description: 'A position in one owner read model. Two positions compare only when their scopes are equal.',
    fields: (t) => ({
      scope: t.exposeString('scope', { nullable: false }),
      sequence: t.exposeInt('sequence', { nullable: false }),
    }),
  } as never);
  // The interface every typed mutation rejection implements. Also one definition for all subgraphs.
  const MutationRejection = builder.interfaceRef<Error>('MutationRejection').implement({
    fields: (t) => ({ message: t.exposeString('message', { nullable: false }) }),
  });
  return Object.assign(builder, { ReadPosition, MutationRejection });
}
/** Where a read stood in one owner's read model. */
export type ReadPosition = { scope: string; sequence: number };
export type Builder = ReturnType<typeof createSubgraphBuilder>;

/** What a subgraph declares about itself. The node hub is generated from these. */
export type SubgraphManifest = {
  name: string;
  adapts: string[];
  /** Node types this subgraph owns, each with the owner's own load-and-authorize function. */
  nodes: Record<string, (context: GatewayContext, localId: string) => Promise<unknown | null>>;
  extends: string[];
};
