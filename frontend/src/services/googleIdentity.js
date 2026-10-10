const GOOGLE_SCRIPT_ID = 'google-gis-script';

let scriptPromise;
let initializedClientId;
let credentialHandler;

export function loadGoogleIdentityScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    const existingScript = document.getElementById(GOOGLE_SCRIPT_ID);
    const script = existingScript || document.createElement('script');
    const onLoad = () => {
      if (window.google?.accounts?.id) resolve();
      else reject(new Error('Google Identity Services loaded without its API.'));
    };
    const onError = () => reject(new Error('Failed to load Google Identity Services.'));

    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });

    if (!existingScript) {
      script.src = 'https://accounts.google.com/gsi/client';
      script.id = GOOGLE_SCRIPT_ID;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }).catch((error) => {
    scriptPromise = null;
    throw error;
  });

  return scriptPromise;
}

export async function initializeGoogleIdentity(clientId, onCredential, isActive = () => true) {
  if (!clientId) throw new Error('Google sign-in is not configured.');
  await loadGoogleIdentityScript();
  if (!isActive()) return () => {};

  if (initializedClientId && initializedClientId !== clientId) {
    throw new Error('Google Identity Services is already configured for a different client.');
  }

  credentialHandler = onCredential;
  if (!initializedClientId) {
    try {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback(response) {
          credentialHandler?.(response);
        },
      });
      initializedClientId = clientId;
    } catch (error) {
      if (credentialHandler === onCredential) credentialHandler = null;
      throw error;
    }
  }

  return () => {
    if (credentialHandler === onCredential) credentialHandler = null;
  };
}
