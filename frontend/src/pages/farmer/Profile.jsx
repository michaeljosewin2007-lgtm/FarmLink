import { useEffect, useState } from 'react';
import { getFarmerProfile, updateFarmerProfile, requestFarmerVerification, apiErrorMessage } from '../../services/api';
import { useAuth } from '../../hooks/useAuth.jsx';
import Spinner from '../../components/Spinner';
import ErrorBanner from '../../components/ErrorBanner';
import SuccessBanner from '../../components/SuccessBanner';
import VerificationBadge from '../../components/VerificationBadge';

export default function FarmerProfile() {
  const { setUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    getFarmerProfile().then((r) => {
      setProfile(r.data.profile);
      setForm({
        full_name: r.data.profile.full_name || '',
        farm_name: r.data.profile.farm_name || '',
        location: r.data.profile.location || '',
        district: r.data.profile.district || '',
        experience_years: r.data.profile.experience_years || '',
        crops_grown: r.data.profile.crops_grown || '',
        phone: r.data.profile.phone || '',
        bio: r.data.profile.bio || '',
      });
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  function set(key, val) { setForm((f) => ({ ...f, [key]: val })); }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true); setError(''); setSuccess('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => { if (v !== '') fd.append(k, v); });
      if (photo) fd.append('photo', photo);
      const r = await updateFarmerProfile(fd);
      setProfile(r.data.profile);
      setUser((u) => ({ ...u, profile: r.data.profile }));
      setSuccess('Profile updated successfully!');
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function requestVerification() {
    try {
      await requestFarmerVerification();
      setProfile((p) => ({ ...p, verification_status: 'PENDING_VERIFICATION' }));
      setSuccess('Verification request submitted!');
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  if (loading) return <div className="py-16 flex justify-center"><Spinner /></div>;
  if (!form) return <p className="text-gray-500">Could not load profile.</p>;

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Farmer Profile</h1>
        <VerificationBadge status={profile?.verification_status} />
      </div>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      {profile?.verification_status === 'UNVERIFIED' && (
        <div className="card p-4 bg-brand-50 border-brand-200 flex items-center justify-between gap-4">
          <div>
            <p className="font-medium text-brand-800">Get Verified as a Farmer</p>
            <p className="text-sm text-brand-600">Verification builds trust and increases buyer inquiries.</p>
          </div>
          <button onClick={requestVerification} className="btn-primary btn-sm flex-shrink-0">Request Verification</button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="card p-6 space-y-4">
        <div>
          <label className="label">Full name</label>
          <input required className="input" value={form.full_name} onChange={(e) => set('full_name', e.target.value)} />
        </div>
        <div>
          <label className="label">Farm name</label>
          <input className="input" value={form.farm_name} onChange={(e) => set('farm_name', e.target.value)} />
        </div>
        <div>
          <label className="label">Location / Village</label>
          <input className="input" value={form.location} onChange={(e) => set('location', e.target.value)} />
        </div>
        <div>
          <label className="label">Experience (Years)</label>
          <input type="number" min="0" className="input" value={form.experience_years} onChange={(e) => set('experience_years', e.target.value)} />
        </div>
        <div>
          <label className="label">Crops Grown</label>
          <input className="input" value={form.crops_grown} onChange={(e) => set('crops_grown', e.target.value)} />
        </div>
        <div>
          <label className="label">Bio</label>
          <textarea rows={3} className="input" value={form.bio} onChange={(e) => set('bio', e.target.value)} />
        </div>
        <button type="submit" disabled={submitting} className="btn-primary w-full">{submitting ? 'Saving...' : 'Save Profile'}</button>
      </form>
    </div>
  );
}
