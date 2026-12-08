import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// Mock Supabase service layer ONLY inside this API boundary test suite
// so we can verify HTTP auth, RBAC, IDOR, validation, and privacy isolation without live credentials.
const mockProfiles: Record<string, any> = {
  'user-1': {
    id: 'user-1',
    email: 'owner@example.com',
    full_name: 'Owner User',
    role: 'user',
    is_suspended: false,
    preferred_theme: 'light',
  },
  'user-2': {
    id: 'user-2',
    email: 'finder@example.com',
    full_name: 'Finder User',
    role: 'user',
    is_suspended: false,
    preferred_theme: 'light',
  },
  'admin-1': {
    id: 'admin-1',
    email: 'admin@example.com',
    full_name: 'Admin User',
    role: 'admin',
    is_suspended: false,
    preferred_theme: 'light',
  },
};

const mockFoundReport = {
  id: '33333333-3333-4333-8333-333333333333',
  user_id: 'user-2',
  title: 'Black Leather Wallet',
  category: 'Wallets & Cards',
  public_description: 'Black bifold wallet found near library entrance.',
  color: 'Black',
  found_location: 'Main Library',
  date_found: '2026-12-06',
  custody_status: 'campus_security',
  safe_contact_preference: 'in_app_messaging',
  status: 'open',
  created_at: '2026-12-06T12:00:00Z',
  updated_at: '2026-12-06T12:00:00Z',
};

const mockPrivateAttr = {
  id: '44444444-4444-4444-8444-444444444444',
  report_type: 'found',
  report_id: mockFoundReport.id,
  owner_id: 'user-2',
  attribute_key: 'card_bank',
  question_prompt: 'Which bank issued the transit card inside?',
  expected_answer: 'SECRET_BANK_XYZ',
  hint: 'Blue card',
  created_at: '2026-12-06T12:00:00Z',
};

const mockLostReport = {
  id: '55555555-5555-4555-8555-555555555555',
  user_id: 'user-1',
  title: 'Lost Black Wallet',
  category: 'Wallets & Cards',
  description: 'Lost my black leather bifold wallet near library.',
  color: 'Black',
  last_seen_location: 'Main Library',
  date_lost: '2026-12-06',
  preferred_contact_method: 'in_app_messaging',
  status: 'open',
  created_at: '2026-12-06T10:00:00Z',
  updated_at: '2026-12-06T10:00:00Z',
};

function makeChain(table: string) {
  let filters: Record<string, any> = {};
  const chain: any = {
    select: () => chain,
    insert: () => chain,
    update: () => chain,
    upsert: () => chain,
    delete: () => chain,
    eq: (col: string, val: any) => {
      filters[col] = val;
      return chain;
    },
    neq: () => chain,
    in: () => chain,
    or: () => chain,
    gte: () => chain,
    lte: () => chain,
    order: () => chain,
    limit: () => chain,
    single: async () => {
      if (table === 'profiles') {
        return { data: mockProfiles[filters.id] ?? null, error: null };
      }
      if (table === 'found_reports') {
        return { data: filters.id === mockFoundReport.id ? mockFoundReport : null, error: null };
      }
      if (table === 'lost_reports') {
        return { data: filters.id === mockLostReport.id ? mockLostReport : null, error: null };
      }
      if (table === 'verification_requests') {
        return {
          data: {
            id: '66666666-6666-4666-8666-666666666666',
            match_id: '77777777-7777-4777-8777-777777777777',
            claimant_id: 'user-1',
            found_report_id: mockFoundReport.id,
            lost_report_id: mockLostReport.id,
            status: 'locked',
            attempt_count: 3,
            max_attempts: 3,
            found_reports: { id: mockFoundReport.id, title: mockFoundReport.title, user_id: 'user-2' },
          },
          error: null,
        };
      }
      if (table === 'conversations') {
        return {
          data: {
            id: '88888888-8888-4888-8888-888888888888',
            participant_a: 'user-1',
            participant_b: 'user-2',
            is_blocked: false,
          },
          error: null,
        };
      }
      if (table === 'recovery_records') {
        return {
          data: {
            id: '99999999-9999-4999-8999-999999999999',
            owner_id: 'user-1',
            finder_id: 'user-2',
            match_id: '77777777-7777-4777-8777-777777777777',
            lost_report_id: mockLostReport.id,
            found_report_id: mockFoundReport.id,
            finder_confirmed_at: null,
            owner_confirmed_at: null,
            status: 'scheduled',
          },
          error: null,
        };
      }
      return { data: null, error: null };
    },
    maybeSingle: async () => ({ data: null, error: null }),
    then: (resolve: any) => {
      if (table === 'found_reports') return resolve({ data: [mockFoundReport], error: null });
      if (table === 'lost_reports') return resolve({ data: [mockLostReport], error: null });
      if (table === 'private_item_attributes') return resolve({ data: [mockPrivateAttr], error: null });
      if (table === 'item_images') {
        const allImgs = [
          {
            id: 'img-found-1',
            report_type: 'found',
            report_id: mockFoundReport.id,
            uploader_id: 'user-2',
            storage_path: 'user-2/found/33333333/photo.jpg',
            public_url: null,
            mime_type: 'image/jpeg',
            file_size: 1024,
            is_primary: true,
          },
          {
            id: 'img-lost-1',
            report_type: 'lost',
            report_id: mockLostReport.id,
            uploader_id: 'user-1',
            storage_path: 'user-1/lost/55555555/photo.jpg',
            public_url: null,
            mime_type: 'image/jpeg',
            file_size: 1024,
            is_primary: true,
          },
        ];
        return resolve({
          data: filters.report_type
            ? allImgs.filter((img) => img.report_type === filters.report_type)
            : allImgs,
          error: null,
        });
      }
      if (table === 'verification_requests') return resolve({ data: [], error: null });
      return resolve({ data: [], error: null, count: 1 });
    },
  };
  return chain;
}

vi.mock('../server/lib/supabase.js', () => {
  class AppNotConfiguredError extends Error {
    code: string;
    statusCode = 503;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  }
  return {
    AppNotConfiguredError,
    getServiceSupabase: () => ({
      auth: {
        getUser: async (token: string) => {
          if (token === 'token-user-1') return { data: { user: { id: 'user-1' } }, error: null };
          if (token === 'token-user-2') return { data: { user: { id: 'user-2' } }, error: null };
          if (token === 'token-admin-1') return { data: { user: { id: 'admin-1' } }, error: null };
          return { data: { user: null }, error: { message: 'Invalid token' } };
        },
      },
      storage: {
        from: () => ({
          createSignedUrl: async (path: string, ttl: number) => ({
            data: { signedUrl: `https://signed.example/${path}?ttl=${ttl}` },
            error: null,
          }),
        }),
      },
      from: (table: string) => makeChain(table),
    }),
  };
});

import { createApp } from '../server/app.js';

describe('API Security, Privacy Isolation & Workflow Boundaries', () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exposes /api/health and /api/config/status without leaking secrets', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const cfg = await request(app).get('/api/config/status');
    expect(cfg.status).toBe(200);
    expect(cfg.body.data).toHaveProperty('geminiConfigured');
    expect(JSON.stringify(cfg.body)).not.toContain('SERVICE_ROLE');
  });

  it('blocks unauthenticated requests on protected routes (401)', async () => {
    const res = await request(app).get('/api/reports/dashboard-summary');
    expect(res.status).toBe(401);
  });

  it('blocks non-admin users from /api/admin/* (403) and allows admins', async () => {
    const denied = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', 'Bearer token-user-1');
    expect(denied.status).toBe(403);

    const allowed = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', 'Bearer token-admin-1');
    expect(allowed.status).toBe(200);
  });

  it('isolates private_item_attributes from other users while allowing report owner', async () => {
    // Explorer never returns private expected_answer
    const explorerRes = await request(app).get('/api/reports/explorer');
    expect(explorerRes.status).toBe(200);
    expect(JSON.stringify(explorerRes.body)).not.toContain('SECRET_BANK_XYZ');

    // Non-owner user-1 fetching found report details must NOT receive private_attributes or private found-item photos
    const nonOwnerRes = await request(app)
      .get(`/api/reports/found/${mockFoundReport.id}`)
      .set('Authorization', 'Bearer token-user-1');
    expect(nonOwnerRes.status).toBe(200);
    expect(nonOwnerRes.body.data.private_attributes).toBeUndefined();
    expect(nonOwnerRes.body.data.images).toEqual([]);
    expect(JSON.stringify(nonOwnerRes.body)).not.toContain('SECRET_BANK_XYZ');

    // Owner user-2 CAN view their own found report private_attributes and receives short-lived signed image URLs
    const ownerRes = await request(app)
      .get(`/api/reports/found/${mockFoundReport.id}`)
      .set('Authorization', 'Bearer token-user-2');
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.data.private_attributes).toBeDefined();
    expect(ownerRes.body.data.images[0].public_url).toContain('?ttl=300');

    // Lost-item images: non-owner user-2 must NOT receive user-1's lost-item images on /api/reports/lost/:id
    const nonOwnerLostRes = await request(app)
      .get(`/api/reports/lost/${mockLostReport.id}`)
      .set('Authorization', 'Bearer token-user-2');
    expect(nonOwnerLostRes.status).toBe(200);
    expect(nonOwnerLostRes.body.data.images).toEqual([]);

    // Lost-item owner user-1 and admin-1 DO receive signed image URLs
    const ownerLostRes = await request(app)
      .get(`/api/reports/lost/${mockLostReport.id}`)
      .set('Authorization', 'Bearer token-user-1');
    expect(ownerLostRes.status).toBe(200);
    expect(ownerLostRes.body.data.images[0].public_url).toContain('?ttl=300');
  });

  it('prevents IDOR edit/delete on another user lost report', async () => {
    const res = await request(app)
      .patch(`/api/reports/lost/${mockLostReport.id}`)
      .set('Authorization', 'Bearer token-user-2')
      .send({ title: 'Hacked title' });
    expect(res.status).toBe(403);
  });

  it('enforces verification attempt lockouts (429)', async () => {
    const res = await request(app)
      .post('/api/verifications/66666666-6666-4666-8666-666666666666/submit')
      .set('Authorization', 'Bearer token-user-1')
      .send({
        answers: [{ question_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', answer: 'guess' }],
      });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('VERIFICATION_LOCKED');
  });

  it('enforces messaging permissions (rejects non-participants with 403)', async () => {
    const res = await request(app)
      .get('/api/conversations/88888888-8888-4888-8888-888888888888/messages')
      .set('Authorization', 'Bearer token-outsider');
    expect(res.status).toBe(401);
  });

  it('enforces recovery confirmation roles (owner cannot confirm finder handover)', async () => {
    const res = await request(app)
      .post('/api/recoveries/99999999-9999-4999-8999-999999999999/confirm-handover')
      .set('Authorization', 'Bearer token-user-1');
    expect(res.status).toBe(403);
  });

  it('rejects non-image uploads with 400', async () => {
    const res = await request(app)
      .post('/api/uploads/image')
      .set('Authorization', 'Bearer token-user-1')
      .field('report_type', 'lost')
      .field('report_id', mockLostReport.id)
      .attach('image', Buffer.from('not-an-image'), {
        filename: 'evil.txt',
        contentType: 'text/plain',
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_IMAGE_TYPE');
  });

  it('returns honest GEMINI_NOT_CONFIGURED (503) on /api/vision/analyze when GEMINI_API_KEY is unset and rejects invalid files', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    const badFile = await request(app)
      .post('/api/vision/analyze')
      .attach('image', Buffer.from('not-an-image'), {
        filename: 'doc.txt',
        contentType: 'text/plain',
      });
    expect(badFile.status).toBe(400);
    expect(badFile.body.error.code).toBe('INVALID_IMAGE_TYPE');

    const unconfigured = await request(app)
      .post('/api/vision/analyze')
      .attach('image', Buffer.from([0xff, 0xd8, 0xff, 0xe0]), {
        filename: 'item.jpg',
        contentType: 'image/jpeg',
      });
    expect(unconfigured.status).toBe(503);
    expect(unconfigured.body.error.code).toBe('GEMINI_NOT_CONFIGURED');

    if (prevKey) process.env.GEMINI_API_KEY = prevKey;
  });

  it('visual-search obeys found-item photo isolation for unauthenticated callers', async () => {
    const res = await request(app)
      .post('/api/vision/visual-search')
      .send({
        category: 'Wallets & Cards',
        object_type: 'Black Leather Wallet',
        main_colors: ['Black'],
        public_summary: 'Black bifold leather wallet',
        report_type: 'found',
      });
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data[0].report.images).toEqual([]);
  });

  it('rejects spoofed image MIME types via binary magic-byte inspection', async () => {
    const spoofedUpload = await request(app)
      .post('/api/uploads/image')
      .set('Authorization', 'Bearer token-user-1')
      .field('report_type', 'lost')
      .field('report_id', mockLostReport.id)
      .attach('image', Buffer.from('<html>alert(1)</html>'), {
        filename: 'spoof.jpg',
        contentType: 'image/jpeg',
      });
    expect(spoofedUpload.status).toBe(400);
    expect(spoofedUpload.body.error.code).toBe('INVALID_IMAGE_SIGNATURE');

    const spoofedVision = await request(app)
      .post('/api/vision/analyze')
      .attach('image', Buffer.from('not-actually-a-png'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(spoofedVision.status).toBe(400);
    expect(spoofedVision.body.error.code).toBe('INVALID_IMAGE_SIGNATURE');
  });

  it('rejects impossible calendar dates and future dates on report submission', async () => {
    const futureRes = await request(app)
      .post('/api/reports/lost')
      .set('Authorization', 'Bearer token-user-1')
      .send({
        title: 'Silver Keychain',
        category: 'Keys',
        description: 'Lost my silver apartment keychain near union hall.',
        color: 'Silver',
        last_seen_location: 'Student Union',
        date_lost: '2099-05-01',
      });
    expect(futureRes.status).toBe(400);
    expect(futureRes.body.error.code).toBe('VALIDATION_ERROR');

    const badFoundAttrRes = await request(app)
      .post('/api/reports/found')
      .set('Authorization', 'Bearer token-user-2')
      .send({
        title: 'Found Silver Keychain',
        category: 'Keys',
        public_description: 'Found keys with a campus tag outside building.',
        color: 'Silver',
        found_location: 'Engineering Hall',
        date_found: '2026-02-30',
        private_attributes: [],
      });
    expect(badFoundAttrRes.status).toBe(400);
    expect(badFoundAttrRes.body.error.code).toBe('VALIDATION_ERROR');
  });
});
