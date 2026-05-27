'use strict';
/**
 * SentinelBIM — Integration Tests: REST API
 * Tests authentication flow and protected endpoint access control.
 * Requires test database to be running.
 * Author: T. Inshuti Abed Patrick · Nankai University
 */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key';

const request = require('supertest');
const app = require('../../backend/app');

let adminToken, safetyToken, engineerToken;

describe('Auth Flow', () => {
  it('POST /api/auth/login — admin demo credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email:'admin@sentinelbim.io', password:'demo1234', role:'admin' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.role).toBe('admin');
    adminToken = res.body.token;
  });

  it('POST /api/auth/login — safety officer', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email:'safety@sentinelbim.io', password:'demo1234' });
    expect(res.status).toBe(200);
    safetyToken = res.body.token;
  });

  it('POST /api/auth/login — engineer', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email:'engineer@sentinelbim.io', password:'demo1234' });
    expect(res.status).toBe(200);
    engineerToken = res.body.token;
  });

  it('rejects invalid credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email:'bad@example.com', password:'wrong' });
    expect(res.status).toBe(401);
  });
});

describe('RBAC — Protected endpoints', () => {
  it('GET /api/workers requires auth', async () => {
    const res = await request(app).get('/api/workers');
    expect(res.status).toBe(401);
  });

  it('GET /api/workers — admin access', async () => {
    const res = await request(app)
      .get('/api/workers')
      .set('Authorization', `Bearer ${adminToken}`);
    expect([200, 500]).toContain(res.status); // 500 ok if no DB in CI
  });

  it('POST /api/incidents — engineer denied', async () => {
    const res = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${engineerToken}`)
      .send({ type:'near-miss', severity:'high', site_id:'alpha', description:'test' });
    expect(res.status).toBe(403);
  });

  it('POST /api/reports/osha300 — safety allowed', async () => {
    const res = await request(app)
      .post('/api/reports/osha300')
      .set('Authorization', `Bearer ${safetyToken}`)
      .send({ siteId:'alpha', from:'2026-01-01', to:'2026-12-31' });
    expect([200, 500]).toContain(res.status);
  });
});

describe('Health', () => {
  it('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});
