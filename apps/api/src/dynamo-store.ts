import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  PutCommand,
  QueryCommand,
  UpdateCommand,
  type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';
import { scoreSortKey, type ScoreRecord, type SessionRecord, type Store } from './store.js';

const TTL_GRACE_S = 3600;

/** Una sola tabla (SRS §6.4): SESSION#id y LEVEL#id/SCORE#... Todo con ExpressionAttributeValues. */
export class DynamoStore implements Store {
  constructor(
    private readonly db: Pick<DynamoDBDocumentClient, 'send'>,
    private readonly table: string,
  ) {}

  async putSession(s: SessionRecord) {
    await this.db.send(
      new PutCommand({
        TableName: this.table,
        Item: {
          pk: `SESSION#${s.id}`,
          sk: 'SESSION',
          levelId: s.levelId,
          seed: s.seed,
          issuedAt: s.issuedAt,
          expiresAt: s.expiresAt,
          used: false,
          ttl: Math.floor(s.expiresAt / 1000) + TTL_GRACE_S,
        },
        ConditionExpression: 'attribute_not_exists(pk)',
      }),
    );
  }

  async consumeSession(id: string, now: number) {
    try {
      await this.db.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { pk: `SESSION#${id}`, sk: 'SESSION' },
          UpdateExpression: 'SET used = :t',
          // Existe, sin usar y vigente: una sola escritura atómica decide quién gana.
          ConditionExpression: 'attribute_exists(pk) AND used = :f AND expiresAt > :now',
          ExpressionAttributeValues: { ':t': true, ':f': false, ':now': now },
        }),
      );
      return true;
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) return false;
      throw e;
    }
  }

  async consumeAsk(id: string, max: number, now: number) {
    try {
      await this.db.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { pk: `SESSION#${id}`, sk: 'SESSION' },
          UpdateExpression: 'SET askCount = if_not_exists(askCount, :zero) + :one',
          // Contador atómico: nunca más de `max` preguntas por sesión, aunque lleguen en paralelo.
          ConditionExpression:
            'attribute_exists(pk) AND expiresAt > :now AND (attribute_not_exists(askCount) OR askCount < :max)',
          ExpressionAttributeValues: { ':zero': 0, ':one': 1, ':max': max, ':now': now },
        }),
      );
      return true;
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) return false;
      throw e;
    }
  }

  async putScore(s: ScoreRecord) {
    const { score: points } = s;
    await this.db.send(
      new PutCommand({
        TableName: this.table,
        Item: {
          pk: `LEVEL#${s.levelId}`,
          sk: scoreSortKey(points, s.sessionId),
          alias: s.alias,
          score: points,
          turns: s.turns,
          createdAt: s.createdAt,
        },
        ConditionExpression: 'attribute_not_exists(pk)',
      }),
    );
  }

  async rankOf(levelId: string, score: number) {
    const out = await this.db.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: 'pk = :pk AND sk < :sk',
        // Puntajes estrictamente mayores: su clave invertida es menor que "SCORE#<clave>#".
        ExpressionAttributeValues: { ':pk': `LEVEL#${levelId}`, ':sk': scoreSortKey(score, '') },
        Select: 'COUNT',
      }),
    );
    return (out.Count ?? 0) + 1;
  }

  async top(levelId: string, limit: number) {
    const out = await this.db.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: 'pk = :pk AND begins_with(sk, :p)',
        ExpressionAttributeValues: { ':pk': `LEVEL#${levelId}`, ':p': 'SCORE#' },
        Limit: limit,
        ScanIndexForward: true,
      }),
    );
    return (out.Items ?? []).map((i) => ({ alias: String(i['alias']), score: Number(i['score']) }));
  }
}
