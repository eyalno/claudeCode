/**
 * Minimal in-memory persistence used by the service layer. In production
 * this would be backed by Postgres + Redis; the interface is kept narrow
 * so swapping in a real datastore only touches this file.
 */
export class InMemoryStore<T extends { id: string }> {
  private readonly records = new Map<string, T>();
  private readonly insertionOrder: string[] = [];

  create(record: T): T {
    this.records.set(record.id, record);
    this.insertionOrder.push(record.id);
    return record;
  }

  get(id: string): T | undefined {
    return this.records.get(id);
  }

  update(id: string, patch: Partial<T>): T | undefined {
    const existing = this.records.get(id);
    if (!existing) return undefined;
    const updated = { ...existing, ...patch };
    this.records.set(id, updated);
    return updated;
  }

  delete(id: string): boolean {
    this.insertionOrder.splice(this.insertionOrder.indexOf(id), 1);
    return this.records.delete(id);
  }

  /** Cursor-based pagination over records in insertion order, newest first. */
  list(opts: { limit: number; cursor?: string }): { items: T[]; hasMore: boolean; nextCursor: string | null } {
    const ordered = [...this.insertionOrder].reverse();
    let startIndex = 0;
    if (opts.cursor) {
      const cursorIndex = ordered.indexOf(opts.cursor);
      startIndex = cursorIndex === -1 ? 0 : cursorIndex + 1;
    }
    const slice = ordered.slice(startIndex, startIndex + opts.limit);
    const items = slice.map((id) => this.records.get(id)).filter((r): r is T => Boolean(r));
    const hasMore = startIndex + opts.limit < ordered.length;
    const nextCursor = hasMore ? slice[slice.length - 1] ?? null : null;
    return { items, hasMore, nextCursor };
  }
}

/**
 * In-memory idempotency key cache. Maps `merchantId:Idempotency-Key` to the
 * previously computed response so retried POSTs return the original result.
 * Production deployments should back this with Redis (TTL ~24h).
 */
export class IdempotencyStore {
  private readonly cache = new Map<string, { requestHash: string; statusCode: number; body: unknown }>();

  get(key: string): { requestHash: string; statusCode: number; body: unknown } | undefined {
    return this.cache.get(key);
  }

  set(key: string, value: { requestHash: string; statusCode: number; body: unknown }): void {
    this.cache.set(key, value);
  }
}

export const idempotencyStore = new IdempotencyStore();
