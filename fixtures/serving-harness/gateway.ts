// One process: the gateway runtime, and four logical subgraphs it executes locally.
import { printSubgraphSchema } from '@apollo/subgraph';
import { createGatewayRuntime } from '@graphql-hive/gateway-runtime';
import { createDefaultExecutor } from '@graphql-mesh/transport-common';
import { composeServices } from '@theguild/federation-composition';
import { parse, print, type GraphQLSchema } from 'graphql';
import { createWorld, ServingContext, type World } from './runtime';
import { conversationsSubgraph, directorySubgraph, documentsSubgraph, nodeHubSubgraph } from './subgraphs';

export function buildSubgraphs(hubOptions: Parameters<typeof nodeHubSubgraph>[1] = {}) {
  const owners = [directorySubgraph(), documentsSubgraph(), conversationsSubgraph()];
  return [...owners, nodeHubSubgraph(owners.map((s) => s.manifest), hubOptions)];
}

export function compose(subgraphs = buildSubgraphs()) {
  const result = composeServices(
    subgraphs.map((s) => ({
      name: s.manifest.name,
      typeDefs: parse(printSubgraphSchema(s.schema)),
      // Never fetched. The gateway only creates a transport entry for a subgraph that has a URL.
      url: `in-process://${s.manifest.name}`,
    })),
  );
  return { subgraphs, result };
}

export type SubgraphCall = { subgraph: string; operation: string; serving: ServingContext | undefined };

export function createServingGateway(
  opts: {
    world?: World;
    hub?: Parameters<typeof nodeHubSubgraph>[1];
    plugins?: unknown[];
    gatewayOptions?: Record<string, unknown>;
  } = {},
) {
  const world = opts.world ?? createWorld();
  const { subgraphs, result } = compose(buildSubgraphs(opts.hub));
  if (!result.supergraphSdl) throw new Error('Composition failed: ' + result.errors?.map((e) => e.message).join('; '));
  const schemas = new Map<string, GraphQLSchema>(subgraphs.map((s) => [s.manifest.name, s.schema]));
  const calls: SubgraphCall[] = [];
  const contexts: ServingContext[] = [];
  const transportKinds: string[] = [];
  const gateway = createGatewayRuntime({
    logging: false,
    maskedErrors: false,
    supergraph: result.supergraphSdl,
    // The in-process seam. Whatever transport kind the supergraph names, execution is local.
    transports(kind: string) {
      transportKinds.push(kind);
      return {
        getSubgraphExecutor({ subgraphName }: { subgraphName: string }) {
          const schema = schemas.get(subgraphName);
          if (!schema) throw new Error(`Unknown subgraph: ${subgraphName}`);
          const execute = createDefaultExecutor(schema);
          // Per-subgraph concerns attach here: this wrapper records a delegation trace.
          return function inProcessExecutor(request: { document: never; context?: { serving?: ServingContext } }) {
            calls.push({
              subgraph: subgraphName,
              operation: print(request.document).replace(/\s+/g, ' '),
              serving: request.context?.serving,
            });
            return execute(request as never);
          };
        },
      };
    },
    plugins: () => [
      {
        // The edge builds exactly one serving context for each client operation.
        onContextBuilding({ context, extendContext }: { context: { request?: Request }; extendContext: (c: object) => void }) {
          const serving = new ServingContext(world, context.request?.headers.get('x-principal') ?? null, context.request?.signal);
          contexts.push(serving);
          extendContext({ serving });
        },
      },
      ...(opts.plugins ?? []),
    ],
    ...(opts.gatewayOptions ?? {}),
  } as never);
  return { gateway, world, calls, contexts, transportKinds, subgraphs, supergraphSdl: result.supergraphSdl, publicSdl: result.publicSdl! };
}
export type Serving = ReturnType<typeof createServingGateway>;

type Body = { query?: string; variables?: Record<string, unknown>; extensions?: Record<string, unknown> };
export async function request(serving: Serving, body: Body, principal: string | null = 'p1') {
  const response = await (serving.gateway as unknown as { fetch: typeof fetch }).fetch('http://edge.local/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(principal ? { 'x-principal': principal } : {}) },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as { data?: any; errors?: any[]; extensions?: any } };
}
export const query = async (serving: Serving, text: string, variables: Record<string, unknown> = {}, principal: string | null = 'p1') =>
  (await request(serving, { query: text, variables }, principal)).body;

/** Open a subscription over GraphQL-over-SSE and read its events one at a time. */
export async function subscribe(serving: Serving, text: string, variables: Record<string, unknown> = {}, principal = 'p1') {
  const controller = new AbortController();
  const response = await (serving.gateway as unknown as { fetch: typeof fetch }).fetch('http://edge.local/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'text/event-stream', 'x-principal': principal },
    body: JSON.stringify({ query: text, variables }),
    signal: controller.signal,
  });
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  type Item = { payload: { data?: any; errors?: any[] } } | { complete: true };
  const queue: Item[] = [];
  let waiting: (() => void) | null = null;
  let ended = false;
  // Read continuously, as a browser does. The server only runs the subscription while it is read.
  void (async () => {
    let buffer = '';
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        for (let i = buffer.indexOf('\n\n'); i >= 0; i = buffer.indexOf('\n\n')) {
          const frame = buffer.slice(0, i);
          buffer = buffer.slice(i + 2);
          const event = /^event: (.*)$/m.exec(frame)?.[1];
          const data = /^data: (.*)$/m.exec(frame)?.[1];
          if (event === 'complete') queue.push({ complete: true });
          else if (data) queue.push({ payload: JSON.parse(data) });
          waiting?.();
        }
      }
    } catch {
      // the client closed the stream
    }
    ended = true;
    waiting?.();
  })();
  async function next(timeoutMs = 2000): Promise<Item | { timeout: true }> {
    const deadline = Date.now() + timeoutMs;
    while (!queue.length) {
      if (ended) return { complete: true };
      const remaining = deadline - Date.now();
      if (remaining <= 0) return { timeout: true };
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, remaining);
        waiting = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
    return queue.shift()!;
  }
  return {
    next,
    contentType: response.headers.get('content-type'),
    async close() {
      controller.abort();
      await Promise.race([reader.cancel().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 50))]);
    },
  };
}
