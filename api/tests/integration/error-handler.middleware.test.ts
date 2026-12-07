import { Prisma } from '@prisma/client';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { NotFoundError } from '@/core/errors/http-errors';
import { errorHandlerMiddleware } from '@/middlewares/error-handler.middleware';

describe('errorHandlerMiddleware', () => {
  it('maps AppError, Prisma errors, and unexpected errors to standardized responses', async () => {
    const app = express();

    app.get('/not-found', () => {
      throw new NotFoundError('Item missing');
    });

    app.get('/prisma-unique', () => {
      throw new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: '6.0.0',
        meta: { target: ['email'] },
      });
    });

    app.get('/unexpected', () => {
      throw new Error('Something crashed');
    });

    app.use(errorHandlerMiddleware);

    const r1 = await request(app).get('/not-found');
    expect(r1.status).toBe(404);
    expect(r1.body.success).toBe(false);
    expect(r1.body.error.code).toBe('NOT_FOUND');

    const r2 = await request(app).get('/prisma-unique');
    expect(r2.status).toBe(409);
    expect(r2.body.error.code).toBe('CONFLICT');

    const r3 = await request(app).get('/unexpected');
    expect(r3.status).toBe(500);
    expect(r3.body.error.code).toBe('INTERNAL_SERVER_ERROR');
  });
});
