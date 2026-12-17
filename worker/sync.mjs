import {base64Url, importKey} from './firestore-reader.mjs';

// The "update prices from Power BI" button. The Worker signs in to Firebase as one fixed service identity and calls
// the existing syncOspPrices function, which reads Power BI and writes the prices. Contract (function source read
// 2026-12-17): POST with X-Firebase-Token -> {ok,count,updatedAt} or {error}; 429 inside its 15 second cooldown.
const AUDIENCE = 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit';
const SIGN_IN = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken';
export const SYNC_UID = 'estimator-sync';

export function parseOperators(value) {
  try {
    const parsed = JSON.parse(value ?? '[]');
    return new Set(Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string' && id.trim()).map(id => id.trim()) : []);
  } catch {
    return new Set();
  }
}

const reply = (status, code, message) => ({status, body: {code, message}});

export function createSyncGate({enabled, operators, signerJson, projectId, apiKey, url, fetch: request = globalThis.fetch, now = Date.now, timeoutMs = 290000} = {}) {
  // "*" means everyone who holds the Estimator entitlement (the session is checked before this runs).
  const allow = parseOperators(operators);

  async function firebaseToken() {
    const account = JSON.parse(signerJson);
    if (account.project_id !== projectId || !account.client_email || !account.private_key) throw new Error('SIGNER');
    const issued = Math.floor(now() / 1000);
    const unsigned = base64Url(JSON.stringify({alg: 'RS256', typ: 'JWT'})) + '.'
      + base64Url(JSON.stringify({iss: account.client_email, sub: account.client_email, aud: AUDIENCE, iat: issued, exp: issued + 3600, uid: SYNC_UID}));
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await importKey(account.private_key), new TextEncoder().encode(unsigned));
    const response = await request(`${SIGN_IN}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({token: `${unsigned}.${base64Url(signature)}`, returnSecureToken: true}),
      signal: AbortSignal.timeout(10000),
    });
    const data = await response.json();
    if (!response.ok || typeof data.idToken !== 'string') throw new Error('SIGN_IN');
    return data.idToken;
  }

  return {
    async run(userId) {
      if (String(enabled).toLowerCase() !== 'true') return reply(503, 'SYNC_NOT_ENABLED', 'การซิงก์ยังไม่เปิดใช้งาน');
      if (!allow.has('*') && !allow.has(userId)) return reply(403, 'SYNC_FORBIDDEN', 'บัญชีนี้ไม่มีสิทธิ์ซิงก์ราคา');
      if (!signerJson || !apiKey || !url) return reply(503, 'SYNC_NOT_CONFIGURED', 'ยังตั้งค่าการซิงก์ไม่ครบ กรุณาติดต่อผู้ดูแล');
      let token;
      try {
        token = await firebaseToken();
      } catch {
        return reply(502, 'SYNC_SIGN_IN_FAILED', 'ยืนยันตัวตนกับ Firebase ไม่สำเร็จ กรุณาติดต่อผู้ดูแล');
      }
      let response, data;
      try {
        response = await request(url, {method: 'POST', headers: {'content-type': 'application/json', 'x-firebase-token': token}, body: '{}', signal: AbortSignal.timeout(timeoutMs)});
        data = await response.json().catch(() => ({}));
      } catch {
        return reply(504, 'SYNC_NO_ANSWER', 'ไม่ได้รับคำตอบจากการซิงก์ ให้รอสักครู่แล้วตรวจเวลาอัปเดตก่อนกดใหม่');
      }
      if (!response.ok || data.ok !== true) {
        const message = typeof data.error === 'string' && data.error ? data.error.slice(0, 200) : 'ซิงก์ราคาไม่สำเร็จ';
        return reply(response.status === 429 ? 429 : 502, 'SYNC_FAILED', message);
      }
      return {status: 200, body: {ok: true, count: Number(data.count) || 0, updatedAt: String(data.updatedAt ?? '')}};
    },
  };
}
