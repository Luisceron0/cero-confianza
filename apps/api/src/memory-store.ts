import type { ScoreRecord, SessionRecord, Store } from './store.js';

/** Implementación en memoria con la misma semántica que DynamoDB (pruebas y desarrollo local). */
export class MemoryStore implements Store {
  readonly sessions = new Map<string, SessionRecord & { used: boolean }>();
  readonly scores: ScoreRecord[] = [];

  async putSession(s: SessionRecord) {
    this.sessions.set(s.id, { ...s, used: false });
  }

  async consumeSession(id: string, now: number) {
    const s = this.sessions.get(id);
    if (!s || s.used || s.expiresAt <= now) return false;
    s.used = true;
    return true;
  }

  readonly asks = new Map<string, number>();

  async consumeAsk(id: string, max: number, now: number) {
    const s = this.sessions.get(id);
    if (!s || s.expiresAt <= now) return false;
    const n = this.asks.get(id) ?? 0;
    if (n >= max) return false;
    this.asks.set(id, n + 1);
    return true;
  }

  async putScore(s: ScoreRecord) {
    this.scores.push(s);
  }

  private sorted(levelId: string) {
    return this.scores
      .filter((s) => s.levelId === levelId)
      .sort((a, b) => b.score - a.score || a.sessionId.localeCompare(b.sessionId));
  }

  async rankOf(levelId: string, score: number) {
    return this.sorted(levelId).filter((s) => s.score > score).length + 1;
  }

  async top(levelId: string, limit: number) {
    return this.sorted(levelId)
      .slice(0, limit)
      .map(({ alias, score }) => ({ alias, score }));
  }
}
