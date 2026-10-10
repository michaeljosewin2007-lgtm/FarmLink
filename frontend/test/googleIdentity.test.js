import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { initializeGoogleIdentity, loadGoogleIdentityScript } from '../src/services/googleIdentity.js';

const originalWindow = globalThis.window;
const originalDocument = globalThis.document;

after(() => {
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
});

test('Google Identity Services script and global initialization are singletons', async () => {
  let scriptInsertions = 0;
  let initializeCalls = 0;
  let providerCallback;
  let releaseScriptLoad;
  const script = {
    listeners: {},
    addEventListener(name, listener) {
      this.listeners[name] = listener;
    },
  };
  const identityApi = {
    initialize(config) {
      initializeCalls += 1;
      providerCallback = config.callback;
    },
  };

  globalThis.window = {};
  globalThis.document = {
    getElementById: () => scriptInsertions ? script : null,
    createElement: () => script,
    head: {
      appendChild() {
        scriptInsertions += 1;
        releaseScriptLoad = () => {
          window.google = { accounts: { id: identityApi } };
          script.listeners.load();
        };
      },
    },
  };

  const firstScriptLoad = loadGoogleIdentityScript();
  const secondScriptLoad = loadGoogleIdentityScript();
  assert.equal(scriptInsertions, 1);

  let staleEffectCancelled = false;
  let mountedCredential;
  let staleCredential;
  const staleInitialization = initializeGoogleIdentity(
    'client-id',
    (response) => { staleCredential = response.credential; },
    () => !staleEffectCancelled,
  );
  const mountedInitialization = initializeGoogleIdentity(
    'client-id',
    (response) => { mountedCredential = response.credential; },
  );
  staleEffectCancelled = true;
  releaseScriptLoad();
  const [,, staleCleanup, unregisterMounted] = await Promise.all([
    firstScriptLoad,
    secondScriptLoad,
    staleInitialization,
    mountedInitialization,
  ]);
  staleCleanup();
  providerCallback({ credential: 'mounted-after-stale-cleanup' });
  assert.equal(mountedCredential, 'mounted-after-stale-cleanup');
  assert.equal(staleCredential, undefined);

  let firstHandlerCalled = false;
  let latestCredential;
  const unregisterFirst = await initializeGoogleIdentity('client-id', () => {
    firstHandlerCalled = true;
  });
  const unregisterLatest = await initializeGoogleIdentity('client-id', (response) => {
    latestCredential = response.credential;
  });

  assert.equal(initializeCalls, 1);
  unregisterFirst();
  providerCallback({ credential: 'current-credential' });
  assert.equal(firstHandlerCalled, false);
  assert.equal(latestCredential, 'current-credential');
  unregisterLatest();
  latestCredential = null;
  providerCallback({ credential: 'after-unmount' });
  assert.equal(latestCredential, null);

  unregisterMounted();
});
