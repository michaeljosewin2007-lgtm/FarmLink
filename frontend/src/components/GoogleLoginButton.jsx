import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getGoogleConfig, googleVerify } from '../services/api';
import { useAuth } from '../hooks/useAuth.jsx';

function loadGoogleScript() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const existing = document.getElementById('google-gis-script');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load Google script')));
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.id = 'google-gis-script';
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load Google script'));
    document.head.appendChild(s);
  });
}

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
    getGoogleConfig()
      .then(async (res) => {
        const clientId = res.data.clientId;
        if (!clientId || !res.data.configured) {
          if (!cancelled) setAvailable(false);
          return;
        }
        await loadGoogleScript();
        if (cancelled) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (response) => {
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
          },
        });
        if (divRef.current) {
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
    return () => { cancelled = true; };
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
