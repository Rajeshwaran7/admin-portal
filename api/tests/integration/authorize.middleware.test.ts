import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { requirePermissions, requireRoles } from '@/middlewares/authorize.middleware';
import { errorHandlerMiddleware } from '@/middlewares/error-handler.middleware';

function buildApp(user?: { id: string; email: string; roles: string[]; permissions: string[] }) {
  const app = express();
  app.use((req, _res, next) => {
    req.user = user;
    next();
  });

  app.get('/admin-only', requireRoles('ADMIN'), (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.post('/products', requirePermissions('products:create', 'products:read'), (_req, res) => {
    res.status(201).json({ ok: true });
  });

  app.use(errorHandlerMiddleware);
  return app;
}

describe('Authorization middlewares (RBAC & Permissions)', () => {
  it('returns 401 when user is unauthenticated', async () => {
    const app = buildApp(undefined);
    const res = await request(app).get('/admin-only');
    expect(res.status).toBe(401);
  });

  it('returns 403 when user lacks required role', async () => {
    const app = buildApp({
      id: 'u1',
      email: 'user@local',
      roles: ['USER'],
      permissions: ['products:read'],
    });
    const res = await request(app).get('/admin-only');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('allows request when user holds required role and permissions', async () => {
    const app = buildApp({
      id: 'u1',
      email: 'admin@local',
      roles: ['ADMIN'],
      permissions: ['products:read', 'products:create'],
    });

    const roleRes = await request(app).get('/admin-only');
    expect(roleRes.status).toBe(200);

    const permRes = await request(app).post('/products');
    expect(permRes.status).toBe(201);
  });

  it('returns 403 when user is missing one of the required permissions', async () => {
    const app = buildApp({
      id: 'u1',
      email: 'reader@local',
      roles: ['USER'],
      permissions: ['products:read'],
    });

    const res = await request(app).post('/products');
    expect(res.status).toBe(403);
    expect(res.body.error.details.missingPermissions).toEqual(['products:create']);
  });
});
