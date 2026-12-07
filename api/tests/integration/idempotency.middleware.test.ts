import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { InMemoryCacheService } from '@/infrastructure/cache/memory.cache';
import { errorHandlerMiddleware } from '@/middlewares/error-handler.middleware';
import { createIdempotencyMiddleware } from '@/middlewares/idempotency.middleware';

describe('Idempotency middleware', () => {
  it('replays cached response on duplicate Idempotency-Key and rejects payload mismatch', async () => {
    const cache = new InMemoryCacheService();
    const app = express();
    app.use(express.json());

    let executionCount = 0;
    app.post('/orders', createIdempotencyMiddleware(cache), (req, res) => {
      executionCount += 1;
      res.status(201).json({ executionCount, payload: req.body });
    });

    app.use(errorHandlerMiddleware);

    const key = 'idem-key-12345678';

    const first = await request(app)
      .post('/orders')
      .set('Idempotency-Key', key)
      .send({ amount: 100 });
    expect(first.status).toBe(201);
    expect(first.body.executionCount).toBe(1);

    // Wait microtask for async cache write
    await new Promise((r) => setTimeout(r, 10));

    const replay = await request(app)
      .post('/orders')
      .set('Idempotency-Key', key)
      .send({ amount: 100 });
    expect(replay.status).toBe(201);
    expect(replay.headers['x-idempotent-replayed']).toBe('true');
    expect(replay.body.executionCount).toBe(1);
    expect(executionCount).toBe(1);

    const mismatch = await request(app)
      .post('/orders')
      .set('Idempotency-Key', key)
      .send({ amount: 200 });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.error.code).toBe('CONFLICT');
  });
});
