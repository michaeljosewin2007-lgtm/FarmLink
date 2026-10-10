import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getGoogleConfig, googleVerify } from '../services/api';
import { useAuth } from '../hooks/useAuth.jsx';
import { initializeGoogleIdentity } from '../services/googleIdentity';

function dashboardPathFor(role) {
  if (role === 'FARMER') return '/farmer/dashboard';
  if (role === 'BUYER') return '/buyer/dashboard';
  return '/admin/dashboard';
}

export default function GoogleLoginButton({ onNeedsOnboarding }) {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const divRef = useRef(null);
  const [available, setAvailable] = useState(null); // null = checking
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let unregisterCredentialHandler;
    getGoogleConfig()
      .then(async (res) => {
        if (cancelled) return;
        const clientId = res.data.clientId;
        if (!clientId || !res.data.configured) {
          if (!cancelled) setAvailable(false);
          return;
        }
        const cleanup = await initializeGoogleIdentity(clientId, async (response) => {
          setError('');
          try {
            const verifyRes = await googleVerify(response.credential);
            const data = verifyRes.data;
            if (data.needsOnboarding) {
              if (onNeedsOnboarding) onNeedsOnboarding(data);
              return;
            }
            await setSession(data.token, data.user);
            navigate(dashboardPathFor(data.user.role));
          } catch (err) {
            setError(err?.response?.data?.error || 'Google sign-in failed. Please try again.');
          }
        }, () => !cancelled);
        if (cancelled) {
          cleanup();
          return;
        }
        unregisterCredentialHandler = cleanup;
        if (divRef.current) {
          divRef.current.replaceChildren();
          window.google.accounts.id.renderButton(divRef.current, {
            theme: 'outline',
            size: 'large',
            width: 340,
            text: 'continue_with',
            shape: 'pill',
          });
        }
        setAvailable(true);
      })
      .catch(() => { if (!cancelled) setAvailable(false); });
    return () => {
      cancelled = true;
      unregisterCredentialHandler?.();
      divRef.current?.replaceChildren();
    };
  }, [setSession, navigate, onNeedsOnboarding]);

  if (available === false) return null;

  return (
    <div className="flex flex-col items-center gap-2">
      {available === null && <div className="h-10 text-xs text-gray-400">Loading Google sign-in…</div>}
      <div ref={divRef} className="flex justify-center" />
      {error && <p className="text-xs text-red-600 text-center">{error}</p>}
    </div>
  );
}
