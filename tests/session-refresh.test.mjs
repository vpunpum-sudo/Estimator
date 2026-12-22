import test from 'node:test';
import assert from 'node:assert/strict';
import {createEstimatorSession, memorySessionStore} from '../worker/session.mjs';
import {createCentralOAuthClient} from '../worker/central-client.mjs';

const origin = 'https://estimator.example.test';
const headers = {cookie: 'estimator-session=s'};
const expired = () => Object.assign(new Error('CENTRAL_UPSTREAM'), {status: 401});

async function setup(refresh) {
  const store = memorySessionStore();
  await store.set('session:s', {tokens: {access_token: 'old', refresh_token: 'r1'}, csrf: 'csrf', absoluteExpiresAt: Date.now() + 60000});
  const central = {
    refresh: token => refresh(token, store),
    estimatorEntitlement: async tokens => {
      if (tokens.access_token === 'old') throw expired();
      return {system_id: 'estimator', active: true, sub: 'user-1'};
    },
  };
  return {store, session: createEstimatorSession({store, central, oauth: {}, origin})};
}

test('an expired Central token is renewed once and the new tokens are kept', async () => {
  const used = [];
  const {store, session} = await setup(async token => { used.push(token); return {access_token: 'new', refresh_token: 'r2'}; });
  assert.equal((await session.authorize(headers)).access.sub, 'user-1');
  assert.equal((await session.authorize(headers)).access.sub, 'user-1');
  assert.deepEqual(used, ['r1']);
  assert.equal((await store.get('session:s')).tokens.refresh_token, 'r2');
});

test('a refused refresh asks for a new sign-in, an outage stays an outage, and a parallel renewal is reused', async () => {
  const refused = await setup(async () => { throw Object.assign(new Error('CENTRAL_UPSTREAM'), {status: 400}); });
  await assert.rejects(refused.session.authorize(headers), /UNAUTHENTICATED/);
  const down = await setup(async () => { throw Object.assign(new Error('CENTRAL_UPSTREAM'), {status: 500}); });
  await assert.rejects(down.session.authorize(headers), /CENTRAL_UPSTREAM/);
  const raced = await setup(async (token, store) => {
    await store.set('session:s', {...await store.get('session:s'), tokens: {access_token: 'new', refresh_token: 'r2'}});
    throw Object.assign(new Error('CENTRAL_UPSTREAM'), {status: 400});
  });
  assert.equal((await raced.session.authorize(headers)).access.sub, 'user-1');
});

test('the refresh request is a public-client refresh_token grant', async () => {
  let sent;
  const client = createCentralOAuthClient({supabaseUrl: 'https://demo.supabase.co', publishableKey: 'key', redirectUri: origin + '/callback', clientId: 'client',
    fetch: async (url, init) => { sent = {url, body: new URLSearchParams(init.body)}; return Response.json({access_token: 'new'}); }});
  await client.refresh('r1');
  assert.equal(sent.url, 'https://demo.supabase.co/auth/v1/oauth/token');
  assert.deepEqual(Object.fromEntries(sent.body), {grant_type: 'refresh_token', client_id: 'client', refresh_token: 'r1'});
});
