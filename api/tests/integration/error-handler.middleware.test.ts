import express from 'express';
import request from 'supertest';
import { EntityNotFoundError, OptimisticLockVersionMismatchError, QueryFailedError } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { NotFoundError } from '@/core/errors/http-errors';
import { errorHandlerMiddleware } from '@/middlewares/error-handler.middleware';

describe('errorHandlerMiddleware', () => {
  it('maps AppError, TypeORM/PostgreSQL errors, and unexpected errors to standardized responses', async () => {
    const app = express();

    app.get('/not-found', () => {
      throw new NotFoundError('Item missing');
    });

    app.get('/typeorm-not-found', () => {
      throw new EntityNotFoundError('ProductEntity', { id: '1' });
    });

    app.get('/typeorm-optimistic', () => {
      throw new OptimisticLockVersionMismatchError('ProductEntity', 1, 2);
    });

    app.get('/pg-unique', () => {
      const driverError = Object.assign(new Error('duplicate key'), {
        code: '23505',
        constraint: 'UQ_users_email',
      });
      throw new QueryFailedError('INSERT INTO users ...', [], driverError);
    });

    app.get('/unexpected', () => {
      throw new Error('Something crashed');
    });

    app.use(errorHandlerMiddleware);

    const r1 = await request(app).get('/not-found');
    expect(r1.status).toBe(404);
    expect(r1.body.success).toBe(false);
    expect(r1.body.error.code).toBe('NOT_FOUND');

    const r2 = await request(app).get('/typeorm-not-found');
    expect(r2.status).toBe(404);
    expect(r2.body.error.code).toBe('NOT_FOUND');

    const r3 = await request(app).get('/typeorm-optimistic');
    expect(r3.status).toBe(409);
    expect(r3.body.error.code).toBe('CONFLICT');

    const r4 = await request(app).get('/pg-unique');
    expect(r4.status).toBe(409);
    expect(r4.body.error.code).toBe('CONFLICT');

    const r5 = await request(app).get('/unexpected');
    expect(r5.status).toBe(500);
    expect(r5.body.error.code).toBe('INTERNAL_SERVER_ERROR');
  });
});
