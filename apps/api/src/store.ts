export interface SessionRecord {
  id: string;
  levelId: string;
  seed: number;
  issuedAt: number;
  expiresAt: number;
}

export interface ScoreRecord {
  levelId: string;
  sessionId: string;
  alias: string;
  score: number;
  turns: number;
  createdAt: number;
}

export interface Store {
  putSession(s: SessionRecord): Promise<void>;
  /** Marca la sesión como usada solo si existe, no está usada y no expiró. true = la consumió. */
  consumeSession(id: string, now: number): Promise<boolean>;
  /** Cuenta una pregunta al tutor si la sesión vive y no supera `max`. true = hay cupo. */
  consumeAsk(id: string, max: number, now: number): Promise<boolean>;
  putScore(s: ScoreRecord): Promise<void>;
  /** Posición (1 = mejor) que ocupa el puntaje entre los del nivel. */
  rankOf(levelId: string, score: number): Promise<number>;
  top(levelId: string, limit: number): Promise<{ alias: string; score: number }[]>;
}

// Puntaje invertido y con ceros a la izquierda: el orden ascendente de la clave de rango es de mayor
// a menor puntaje. El sessionId desempata y evita colisiones.
export const MAX_SCORE_KEY = 999_999;
export const scoreSortKey = (score: number, sessionId: string) =>
  `SCORE#${String(MAX_SCORE_KEY - score).padStart(6, '0')}#${sessionId}`;
