/**
 * Supabase Edge Function: word-write
 * ─────────────────────────────────────────────────────────────
 * Secures writes to the `words` table now that Supabase Auth/RLS
 * is no longer used (auth moved to Firebase).
 *
 * Flow:
 *   1. Browser sends { action, payload } + Firebase ID token
 *   2. This function verifies the Firebase JWT (via JWKS, same as
 *      the Cloudflare Worker does for audio uploads)
 *   3. Checks the user's role in Firestore ghomala_users/{uid}
 *   4. If admin/editor → performs the DB write using the SERVICE
 *      ROLE key (bypasses RLS) — this key is safe here because it
 *      never leaves the server
 *   5. Returns the result to the browser
 *
 * Deploy:
 *   supabase functions deploy word-write
 *   supabase secrets set FIREBASE_PROJECT_ID=lanye-ghomala
 *   supabase secrets set FIREBASE_WEB_API_KEY=AIzaSy...
 *   (SUPABASE_SERVICE_ROLE_KEY and SUPABASE_URL are auto-injected
 *    by Supabase for Edge Functions — no need to set them manually)
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { createRemoteJWKSet, jwtVerify } from 'https://esm.sh/jose@5';

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

const FIREBASE_PROJECT_ID    = Deno.env.get('FIREBASE_PROJECT_ID')!;
const FIREBASE_WEB_API_KEY   = Deno.env.get('FIREBASE_WEB_API_KEY')!;
const SUPABASE_URL           = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: CORS_HEADERS });
  }

  try {
    // ── 1. Verify Firebase ID token ─────────────────────────────
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Missing auth token' }, 401);

    const uid = await verifyFirebaseToken(token);
    if (!uid) return json({ error: 'Invalid or expired token' }, 401);

    // ── 2. Check role in Firestore ──────────────────────────────
    const role = await fetchRole(uid);
    if (role !== 'admin' && role !== 'editor') {
      return json({ error: 'Forbidden — need admin or editor role' }, 403);
    }

    // ── 3. Parse request ─────────────────────────────────────────
    const { action, payload } = await req.json();
    if (!action || !payload) {
      return json({ error: 'Missing action or payload' }, 400);
    }

    // ── 4. Execute with service-role client (bypasses RLS) ──────
    const supa = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);

    let result;
    switch (action) {
      case 'create':
        result = await supa.from('words').insert(payload).select().single();
        break;
      case 'update':
        if (!payload.id) return json({ error: 'Missing payload.id for update' }, 400);
        result = await supa.from('words').update(payload.data).eq('id', payload.id).select().single();
        break;
      case 'delete':
        // Delete requires admin, not just editor
        if (role !== 'admin') return json({ error: 'Forbidden — delete requires admin role' }, 403);
        if (!payload.id) return json({ error: 'Missing payload.id for delete' }, 400);
        result = await supa.from('words').delete().eq('id', payload.id);
        break;
      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }

    if (result.error) return json({ error: result.error.message }, 500);
    return json({ data: result.data }, 200);

  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

async function verifyFirebaseToken(token: string): Promise<string | null> {
  try {
    const jwks = createRemoteJWKSet(new URL(FIREBASE_JWKS_URL));
    const { payload } = await jwtVerify(token, jwks, {
      issuer:   `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      audience: FIREBASE_PROJECT_ID,
    });
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch { return null; }
}

async function fetchRole(uid: string): Promise<string | null> {
  const url =
    `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents/ghomala_users/${uid}?key=${FIREBASE_WEB_API_KEY}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    return data.fields?.role?.stringValue ?? null;
  } catch { return null; }
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}
