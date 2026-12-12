import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { describe, expect, it } from 'vitest';
import { DynamoStore } from './dynamo-store.js';
import { scoreSortKey } from './store.js';

function fake(reply: (cmd: unknown) => unknown = () => ({})) {
  const sent: unknown[] = [];
  const db = {
    send: async (cmd: unknown) => {
      sent.push(cmd);
      const r = reply(cmd);
      if (r instanceof Error) throw r;
      return r;
    },
  };
  return { db: db as never, sent };
}
const input = (c: unknown) => (c as { input: Record<string, unknown> }).input;

describe('DynamoStore', () => {
  it('putSession es condicional y fija TTL', async () => {
    const { db, sent } = fake();
    await new DynamoStore(db, 'T').putSession({
      id: 's1',
      levelId: 'a05',
      seed: 1,
      issuedAt: 1000,
      expiresAt: 2_000_000,
    });
    expect(sent[0]).toBeInstanceOf(PutCommand);
    expect(input(sent[0])['ConditionExpression']).toBe('attribute_not_exists(pk)');
    expect((input(sent[0])['Item'] as { ttl: number }).ttl).toBe(2000 + 3600);
  });

  it('consumeSession usa una condición atómica con valores parametrizados', async () => {
    const { db, sent } = fake();
    expect(await new DynamoStore(db, 'T').consumeSession('s1', 5)).toBe(true);
    const i = input(sent[0]);
    expect(sent[0]).toBeInstanceOf(UpdateCommand);
    expect(i['ConditionExpression']).toContain('used = :f');
    expect(i['ConditionExpression']).toContain('expiresAt > :now');
    expect(i['ExpressionAttributeValues']).toEqual({ ':t': true, ':f': false, ':now': 5 });
    expect(i['Key']).toEqual({ pk: 'SESSION#s1', sk: 'SESSION' });
  });

  it('consumeSession: condición fallida = false; otro error se propaga', async () => {
    const failed = fake(() => new ConditionalCheckFailedException({ message: 'x', $metadata: {} }));
    expect(await new DynamoStore(failed.db, 'T').consumeSession('s1', 5)).toBe(false);
    const boom = fake(() => new Error('throttled'));
    await expect(new DynamoStore(boom.db, 'T').consumeSession('s1', 5)).rejects.toThrow(
      'throttled',
    );
  });

  it('putScore guarda la clave invertida y no el registro de jugadas', async () => {
    const { db, sent } = fake();
    await new DynamoStore(db, 'T').putScore({
      levelId: 'a05',
      sessionId: 's1',
      alias: 'Luis',
      score: 600,
      turns: 7,
      createdAt: 9,
    });
    const item = input(sent[0])['Item'] as Record<string, unknown>;
    expect(item['pk']).toBe('LEVEL#a05');
    expect(item['sk']).toBe('SCORE#999399#s1');
    expect(Object.keys(item)).not.toContain('moves');
  });

  it('rankOf cuenta solo puntajes estrictamente mayores', async () => {
    const { db, sent } = fake(() => ({ Count: 3 }));
    expect(await new DynamoStore(db, 'T').rankOf('a05', 500)).toBe(4);
    expect(sent[0]).toBeInstanceOf(QueryCommand);
    expect(input(sent[0])['ExpressionAttributeValues']).toEqual({
      ':pk': 'LEVEL#a05',
      ':sk': 'SCORE#999499#',
    });
  });

  it('top mapea alias y puntaje y pide el orden ascendente de la clave', async () => {
    const { db, sent } = fake(() => ({
      Items: [
        { alias: 'A', score: 600, pk: 'x' },
        { alias: 'B', score: 500 },
      ],
    }));
    expect(await new DynamoStore(db, 'T').top('a05', 20)).toEqual([
      { alias: 'A', score: 600 },
      { alias: 'B', score: 500 },
    ]);
    expect(input(sent[0])['Limit']).toBe(20);
    expect(input(sent[0])['ScanIndexForward']).toBe(true);
  });

  it('la clave de rango ordena de mayor a menor puntaje', () => {
    const keys = [100, 600, 300].map((s) => scoreSortKey(s, 'x')).sort();
    expect(keys).toEqual([scoreSortKey(600, 'x'), scoreSortKey(300, 'x'), scoreSortKey(100, 'x')]);
  });
});

describe('DynamoStore.consumeAsk', () => {
  it('contador atómico condicionado a la vigencia y al máximo', async () => {
    const { db, sent } = fake();
    expect(await new DynamoStore(db, 'T').consumeAsk('s1', 10, 7)).toBe(true);
    const i = input(sent[0]);
    expect(i['ConditionExpression']).toContain('askCount < :max');
    expect(i['ConditionExpression']).toContain('expiresAt > :now');
    expect(i['ExpressionAttributeValues']).toEqual({
      ':zero': 0,
      ':one': 1,
      ':max': 10,
      ':now': 7,
    });
  });
  it('sin cupo = false; otro error se propaga', async () => {
    const f = fake(() => new ConditionalCheckFailedException({ message: 'x', $metadata: {} }));
    expect(await new DynamoStore(f.db, 'T').consumeAsk('s1', 10, 7)).toBe(false);
    const b = fake(() => new Error('boom'));
    await expect(new DynamoStore(b.db, 'T').consumeAsk('s1', 10, 7)).rejects.toThrow('boom');
  });
});
