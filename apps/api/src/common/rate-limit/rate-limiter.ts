export interface RateLimitRule {
  limit: number;
  windowMs: number;
}

/**
 * Fixed-window counter kept in memory. Enough for one API instance; with several
 * instances each one counts on its own, so move this to Redis when the API scales out.
 */
export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();
  private readonly sweeper: NodeJS.Timeout;

  constructor() {
    this.sweeper = setInterval(() => this.sweep(), 60_000);
    this.sweeper.unref();
  }

  /** Counts one hit. Returns the seconds to wait when the limit is exceeded, or 0 when allowed. */
  hit(key: string, rule: RateLimitRule): number {
    const now = Date.now();
    let entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + rule.windowMs };
      this.hits.set(key, entry);
    }
    entry.count += 1;
    return entry.count > rule.limit ? Math.ceil((entry.resetAt - now) / 1000) : 0;
  }

  stop(): void {
    clearInterval(this.sweeper);
  }

  private sweep(): void {
    const now = Date.now();
    for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key);
  }
}
