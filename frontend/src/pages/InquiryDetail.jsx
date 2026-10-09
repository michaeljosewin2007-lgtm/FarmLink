import { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  getInquiryDetail, respondToInquiry, createOffer, acceptOffer, rejectOffer,
  createReview, translateMessage, getAssistantLanguage, apiErrorMessage,
  getChatAttachmentConfig, getInquiryAttachment, sendInquiryImage,
} from '../services/api';
import { useAuth } from '../hooks/useAuth.jsx';
import Spinner from '../components/Spinner';
import StatusBadge from '../components/StatusBadge';
import ErrorBanner from '../components/ErrorBanner';
import SuccessBanner from '../components/SuccessBanner';
import { TradeAgreement } from '../components/TransactionFlow';

const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'ta', name: 'தமிழ் (Tamil)' },
  { code: 'hi', name: 'हिन्दी (Hindi)' },
  { code: 'te', name: 'తెలుగు (Telugu)' },
  { code: 'kn', name: 'ಕನ್ನಡ (Kannada)' },
  { code: 'ml', name: 'മലയാളം (Malayalam)' },
  { code: 'mr', name: 'मराठी (Marathi)' },
  { code: 'bn', name: 'বাংলা (Bengali)' },
];

const DEFAULT_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function renderChatText(text) {
  const parts = [];
  const urlPattern = /https?:\/\/[^\s<>"'`]+/gi;
  let cursor = 0;
  let match;
  let key = 0;
  while ((match = urlPattern.exec(text)) !== null) {
    const rawUrl = match[0];
    const trailingPunctuation = rawUrl.match(/[),.!?;:]+$/)?.[0] || '';
    const candidate = trailingPunctuation ? rawUrl.slice(0, -trailingPunctuation.length) : rawUrl;
    let safeUrl = null;
    try {
      const parsed = new URL(candidate);
      if (['http:', 'https:'].includes(parsed.protocol) && parsed.hostname && !parsed.username && !parsed.password) {
        safeUrl = parsed.href;
      }
    } catch {
      safeUrl = null;
    }
    parts.push(text.slice(cursor, match.index));
    if (safeUrl) {
      parts.push(
        <a key={key++} href={safeUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 break-all">
          {candidate}
        </a>,
      );
    } else {
      parts.push(candidate);
    }
    if (trailingPunctuation) parts.push(trailingPunctuation);
    cursor = match.index + rawUrl.length;
  }
  parts.push(text.slice(cursor));
  return parts;
}

export default function InquiryDetail() {
  const { id } = useParams();
  const { user } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reply, setReply] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [maxImageBytes, setMaxImageBytes] = useState(DEFAULT_MAX_IMAGE_BYTES);
  const [imageUrls, setImageUrls] = useState({});
  const [imageLoadErrors, setImageLoadErrors] = useState({});
  const [viewingImage, setViewingImage] = useState(null);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Offer form
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerForm, setOfferForm] = useState({ quantity: '', unit: 'quintal', offered_price: '', price_unit: 'per quintal', delivery_date: '', notes: '' });
  const [submittingOffer, setSubmittingOffer] = useState(false);

  // Review form
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  // Translation
  const [translateLang, setTranslateLang] = useState('en');
  const [translations, setTranslations] = useState({});
  const [translationErrors, setTranslationErrors] = useState({});
  const [translationLoading, setTranslationLoading] = useState({});
  const [sameLanguageMessages, setSameLanguageMessages] = useState({});
  const [showOriginal, setShowOriginal] = useState({});

  const messagesEndRef = useRef(null);
  const imageInputRef = useRef(null);

  const loadDetail = () => {
    getInquiryDetail(id)
      .then((res) => {
        setData(res.data);
        if (res.data.myReview) setReviewSubmitted(true);
      })
      .catch((err) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadDetail(); }, [id]);

  useEffect(() => {
    let current = true;
    getChatAttachmentConfig()
      .then((response) => {
        if (current && Number.isSafeInteger(response.data?.maxImageBytes) && response.data.maxImageBytes > 0) {
          setMaxImageBytes(response.data.maxImageBytes);
        }
      })
      .catch((err) => {
        if (current) setError(apiErrorMessage(err));
      });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!selectedImage) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(selectedImage);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedImage]);

  useEffect(() => {
    const attachments = (data?.messages || []).filter((message) => message.attachment_filename);
    if (!attachments.length) {
      setImageUrls({});
      setImageLoadErrors({});
      return undefined;
    }
    let current = true;
    const objectUrls = [];
    Promise.all(attachments.map(async (message) => {
      try {
        const response = await getInquiryAttachment(id, message.attachment_filename);
        if (!current) return [message.id, null, null];
        const objectUrl = URL.createObjectURL(response.data);
        objectUrls.push(objectUrl);
        return [message.id, objectUrl, null];
      } catch {
        return [message.id, null, 'This image could not be loaded. Refresh the conversation to retry.'];
      }
    })).then((results) => {
      if (!current) return;
      setImageUrls(Object.fromEntries(results.filter(([, url]) => url).map(([messageId, url]) => [messageId, url])));
      setImageLoadErrors(Object.fromEntries(results.filter(([, url]) => !url).map(([messageId, , message]) => [messageId, message])));
      setViewingImage(null);
    });
    return () => {
      current = false;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [data?.messages, id]);

  useEffect(() => {
    if (!viewingImage) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setViewingImage(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [viewingImage]);

  useEffect(() => {
    let current = true;
    getAssistantLanguage()
      .then((response) => {
        if (current && LANGUAGES.some((language) => language.code === response.data?.assistant_lang)) {
          setTranslateLang(response.data.assistant_lang);
        }
      })
      .catch((err) => {
        if (current) setError(apiErrorMessage(err));
      });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [data?.messages]);

  async function handleSendReply(e) {
    e.preventDefault();
    const caption = reply.trim();
    if (!caption && !selectedImage) return;
    setSubmittingReply(true);
    setError('');
    try {
      if (selectedImage) await sendInquiryImage(id, selectedImage, caption);
      else await respondToInquiry(id, { message: caption });
      setReply('');
      setSelectedImage(null);
      setUploadFailed(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
      loadDetail();
    } catch (err) {
      setError(apiErrorMessage(err));
      setUploadFailed(Boolean(selectedImage));
    } finally {
      setSubmittingReply(false);
    }
  }

  function handleSelectImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
      setError('Choose a JPEG, PNG, or WebP image.');
      event.target.value = '';
      return;
    }
    if (file.size > maxImageBytes) {
      setError(`Choose an image no larger than ${(maxImageBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB.`);
      event.target.value = '';
      return;
    }
    setError('');
    setUploadFailed(false);
    setSelectedImage(file);
  }

  async function handleUpdateStatus(newStatus) {
    setError('');
    setSuccess('');
    try {
      await respondToInquiry(id, { status: newStatus });
      setSuccess(`Status updated to ${newStatus}.`);
      loadDetail();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  async function handleCreateOffer(e) {
    e.preventDefault();
    setSubmittingOffer(true);
    setError('');
    try {
      await createOffer(id, offerForm);
      setOfferOpen(false);
      setOfferForm({ quantity: '', unit: 'quintal', offered_price: '', price_unit: 'per quintal', delivery_date: '', notes: '' });
      setSuccess('Offer submitted successfully!');
      loadDetail();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmittingOffer(false);
    }
  }

  async function handleAcceptOffer(offerId) {
    setError('');
    try {
      await acceptOffer(offerId);
      setSuccess('Offer accepted! Transaction created.');
      loadDetail();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  async function handleRejectOffer(offerId) {
    setError('');
    try {
      await rejectOffer(offerId);
      setSuccess('Offer declined.');
      loadDetail();
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  async function handleTranslate(msgId, text) {
    setTranslationLoading((prev) => ({ ...prev, [msgId]: true }));
    setTranslationErrors((prev) => { const next = { ...prev }; delete next[msgId]; return next; });
    try {
      const response = await translateMessage({ text, messageId: msgId, targetLang: translateLang, sourceLang: 'auto' });
      if (response.data.unchanged || response.data.translated === text) {
        setSameLanguageMessages((prev) => ({ ...prev, [msgId]: translateLang }));
        setTranslations((prev) => { const next = { ...prev }; delete next[msgId]; return next; });
      } else {
        setTranslations((prev) => ({ ...prev, [msgId]: { text: response.data.translated, targetLang: translateLang } }));
        setShowOriginal((prev) => ({ ...prev, [msgId]: false }));
        setSameLanguageMessages((prev) => { const next = { ...prev }; delete next[msgId]; return next; });
      }
    } catch (err) {
      const code = err?.response?.data?.errorCode || 'AI_TRANSLATION_REQUEST_FAILED';
      const message = err?.response?.data?.error || 'Translation failed. The original message is unchanged.';
      setTranslationErrors((prev) => ({
        ...prev,
        [msgId]: `${code}: ${message}`,
      }));
    } finally {
      setTranslationLoading((prev) => ({ ...prev, [msgId]: false }));
    }
  }

  function renderTranslationControls(msgKey, text, isMine) {
    if (isMine || !text.trim()) return null;
    const translation = translations[msgKey];
    const hasCurrentTranslation = translation?.targetLang === translateLang;
    const alreadyInLanguage = sameLanguageMessages[msgKey] === translateLang;
    return (
      <div className="ml-1 mt-1 flex flex-wrap items-center gap-2">
        {hasCurrentTranslation && (
          <button
            type="button"
            onClick={() => setShowOriginal((prev) => ({ ...prev, [msgKey]: !prev[msgKey] }))}
            className="text-[11px] font-semibold text-brand-700 underline underline-offset-2"
          >
            {showOriginal[msgKey] ? 'Show translation' : 'Show original'}
          </button>
        )}
        {!hasCurrentTranslation && !alreadyInLanguage && (
          <button
            type="button"
            disabled={translationLoading[msgKey]}
            onClick={() => handleTranslate(msgKey, text)}
            className="text-[11px] font-semibold text-brand-700 underline underline-offset-2 disabled:opacity-50"
          >
            {translationLoading[msgKey] ? 'Translating…' : translationErrors[msgKey] ? 'Retry translation' : `Translate to ${LANGUAGES.find((language) => language.code === translateLang)?.name || translateLang}`}
          </button>
        )}
        {alreadyInLanguage && (
          <span className="text-[11px] text-gray-500">Already in your selected language</span>
        )}
        {translationErrors[msgKey] && (
          <span role="status" className="text-[11px] text-red-600">{translationErrors[msgKey]}</span>
        )}
      </div>
    );
  }

  async function handleSubmitReview(e) {
    e.preventDefault();
    setSubmittingReview(true);
    setError('');
    try {
      await createReview({ inquiry_id: Number(id), rating, review_text: reviewText.trim() || undefined });
      setSuccess('Review submitted. Thank you!');
      setReviewSubmitted(true);
      loadDetail();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmittingReview(false);
    }
  }

  if (loading) return <div className="py-16 flex justify-center"><Spinner /></div>;
  if (!data || !data.inquiry) return <div className="py-16 text-center text-gray-500">Inquiry not found.</div>;

  const { inquiry, messages, farmer, buyer, listing, requirement, offers = [], transaction, myReview, userRole } = data;
  const isFarmer = userRole === 'FARMER';
  const otherPartyName = isFarmer ? buyer?.full_name : farmer?.full_name;
  const backLink = isFarmer ? '/farmer/inquiries' : '/buyer/inquiries';

  // Partition offers
  const activeOffer = offers.find((o) => o.status === 'OFFERED' || o.status === 'COUNTERED');
  const acceptedOffer = offers.find((o) => o.status === 'ACCEPTED');
  const isMyOffer = activeOffer && activeOffer.sender_user_id === user?.id;
  const canRespondToOffer = activeOffer && activeOffer.receiver_user_id === user?.id;
  // Sender of the active offer is waiting on the recipient — no accept/counter/decline for them
  const waitingOnOtherParty = activeOffer && isMyOffer;
  const dealAgreed = !!acceptedOffer || inquiry.status === 'ACCEPTED' || !!transaction;

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-16">
      {/* Header */}
      <div className="flex items-center justify-between">
        <Link to={backLink} className="text-sm font-bold text-brand-700 hover:text-brand-800 flex items-center gap-1">
          &larr; Back
        </Link>
        <StatusBadge status={inquiry.status} />
      </div>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      {/* Deal Card */}
      <div className="card p-5 border-l-4 border-brand-600 bg-white">
        <h1 className="text-xl font-black text-gray-900">
          {listing ? `Produce: ${listing.crop_name}` : requirement ? `Requirement: ${requirement.crop_name}` : 'Agricultural Trade'}
        </h1>
        <p className="text-sm text-gray-500 mt-0.5">
          Direct negotiation with <span className="font-bold text-gray-800">{otherPartyName}</span>
        </p>
        {listing && (
          <div className="mt-2 flex gap-4 flex-wrap text-xs text-gray-600">
            <span>📦 {listing.quantity} {listing.unit}</span>
            <span>💰 ₹{Number(listing.expected_price).toLocaleString('en-IN')} {listing.price_unit}</span>
            <span>📍 {listing.location}</span>
          </div>
        )}
      </div>

      {/* The accepted offer remains visible as a record; deal arrangements stay between participants. */}
      {transaction && (
        <div className="space-y-4">
          <TradeAgreement agreement={{
            transactionId: transaction.id,
            crop: transaction.crop_name,
            quantity: transaction.quantity,
            unit: transaction.unit,
            qualityGrade: transaction.quality_grade,
            agreedPrice: transaction.agreed_price,
            priceUnit: transaction.price_unit,
            totalAmount: transaction.total_amount,
            deliveryDate: transaction.expected_delivery_date,
            agreedAt: transaction.created_at,
          }} />
          <p className="card p-4 text-sm text-gray-700">
            This is your agreed-deal record. Discuss payment, pickup, transport, and delivery directly with each other in FarmLink chat. FarmLink does not process payments or arrange logistics.
          </p>
        </div>
      )}

      {/* ✅ STRUCTURED OFFER CARDS — role-aware & state-aware */}
      <div className="card p-5 bg-amber-50/60 border border-amber-200">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-black text-gray-900 flex items-center gap-2">
            🤝 Price Negotiation
          </h3>
          {inquiry.status !== 'COMPLETED' && inquiry.status !== 'DECLINED' && !activeOffer && !dealAgreed && (
            <button onClick={() => setOfferOpen(true)} className="btn-primary btn-sm text-xs bg-amber-600 hover:bg-amber-700">
              + Make Offer
            </button>
          )}
        </div>

        {offers.length === 0 ? (
          <div className="text-center py-3 bg-white rounded-xl border border-amber-100 text-sm text-gray-500">
            No structured offers yet. Use the "Make Offer" button to start price negotiation.
          </div>
        ) : (
          <div className="space-y-3">
            {offers.map((offer) => {
              const isOfferMine = offer.sender_user_id === user?.id;
              const senderIsBuyer = offer.sender_user_id === buyer?.user_id;
              const senderName = senderIsBuyer ? (buyer?.full_name || 'Buyer') : (farmer?.full_name || 'Farmer');
              const isRecipient = offer.receiver_user_id === user?.id;
              const isActive = offer.id === activeOffer?.id;
              const showOriginalPrice = listing && Number(listing.expected_price) !== Number(offer.offered_price);
              const statusColors = {
                OFFERED: 'border-amber-300 bg-amber-50',
                COUNTERED: 'border-blue-300 bg-blue-50',
                ACCEPTED: 'border-emerald-300 bg-emerald-50',
                REJECTED: 'border-red-200 bg-red-50 opacity-60',
                CANCELLED: 'border-gray-200 bg-gray-50 opacity-60',
              };
              return (
                <div key={offer.id} className={`rounded-xl border-2 p-4 ${statusColors[offer.status] || 'border-gray-200'}`}>
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="space-y-1">
                      <p className="font-extrabold text-gray-900 text-base">
                        ₹{Number(offer.offered_price).toLocaleString('en-IN')} <span className="text-sm font-normal text-gray-500">{offer.price_unit}</span>
                        {showOriginalPrice && (
                          <span className="ml-2 text-xs font-normal text-gray-400 line-through">
                            Listing: ₹{Number(listing.expected_price).toLocaleString('en-IN')} {listing.price_unit}
                          </span>
                        )}
                      </p>
                      <p className="text-sm text-gray-700">
                        <span className="text-gray-500">Volume:</span> <span className="font-bold">{offer.quantity} {offer.unit}</span>
                      </p>
                      {offer.delivery_date && (
                        <p className="text-sm text-gray-700">
                          <span className="text-gray-500">Delivery:</span> <span className="font-semibold">by {new Date(offer.delivery_date).toLocaleDateString('en-IN')}</span>
                        </p>
                      )}
                      {offer.notes && (
                        <p className="text-xs text-gray-600 mt-1 italic">
                          <span className="not-italic font-semibold text-gray-500">Message: </span>“{offer.notes}”
                        </p>
                      )}
                      <p className="text-xs text-gray-500 mt-1">
                        {isOfferMine ? 'Your offer' : `Offer from`} {!isOfferMine && <span className="font-bold text-gray-800">{senderName}</span>}
                        {isOfferMine && offer.status === 'OFFERED' && <span className="text-gray-400"> • sent to {otherPartyName}</span>}
                        {' · '}
                        {new Date(offer.created_at.replace(' ', 'T')).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`text-xs font-black px-2.5 py-1 rounded-full ${
                        offer.status === 'ACCEPTED' ? 'bg-emerald-100 text-emerald-800' :
                        offer.status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                        offer.status === 'COUNTERED' ? 'bg-blue-100 text-blue-800' :
                        'bg-amber-100 text-amber-800'
                      }`}>
                        {offer.status}
                      </span>
                      {isActive && isOfferMine && (
                        <p className="text-[10px] font-bold text-amber-700 mt-1 uppercase tracking-wide">
                          Waiting for {otherPartyName}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Only the RECIPIENT of the active offer can accept / counter / decline */}
                  {canRespondToOffer && isActive && (
                    <div className="flex gap-2 mt-3 pt-2 border-t border-gray-200">
                      <button onClick={() => handleAcceptOffer(offer.id)} className="btn-primary btn-sm flex-1 bg-emerald-600 hover:bg-emerald-700">
                        ✓ Accept {offer.status === 'COUNTERED' ? 'Counter-Offer' : 'Offer'}
                      </button>
                      <button onClick={() => { setOfferOpen(true); }} className="btn-secondary btn-sm text-xs">
                        Counter
                      </button>
                      <button onClick={() => handleRejectOffer(offer.id)} className="btn-ghost btn-sm text-red-600 text-xs">
                        Decline
                      </button>
                    </div>
                  )}

                  {/* Sender of the active offer: waiting state, no unilateral actions */}
                  {isActive && isOfferMine && (
                    <div className="mt-3 pt-2 border-t border-gray-200 text-xs text-gray-600 bg-white/60 rounded-lg px-3 py-2">
                      ⏳ Offer sent to <span className="font-bold">{otherPartyName}</span> — they can accept, counter, or decline this offer. You can continue chatting below.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ✅ DEAL AGREED banner (after recipient accepts) */}
      {dealAgreed && !activeOffer && (
        <div className="card p-5 bg-emerald-50 border-2 border-emerald-300">
          <h3 className="font-black text-emerald-900 flex items-center gap-2 text-base mb-2">
            ✓ Deal Agreed
          </h3>
          {acceptedOffer ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
              <div><p className="text-[11px] text-gray-500">Agreed Price</p><p className="font-bold text-gray-900">₹{Number(acceptedOffer.offered_price).toLocaleString('en-IN')} {acceptedOffer.price_unit}</p></div>
              <div><p className="text-[11px] text-gray-500">Quantity</p><p className="font-bold text-gray-900">{acceptedOffer.quantity} {acceptedOffer.unit}</p></div>
              <div><p className="text-[11px] text-gray-500">Delivery By</p><p className="font-bold text-gray-900">{acceptedOffer.delivery_date ? new Date(acceptedOffer.delivery_date).toLocaleDateString('en-IN') : '—'}</p></div>
              <div><p className="text-[11px] text-gray-500">Total Value</p><p className="font-bold text-emerald-700">₹{(Number(acceptedOffer.offered_price) * Number(acceptedOffer.quantity)).toLocaleString('en-IN')}</p></div>
            </div>
          ) : (
            <p className="text-sm text-gray-700">The deal has been agreed. Use chat to coordinate the remaining arrangements directly with each other.</p>
          )}
        </div>
      )}

      {/* ✅ STATUS QUICK ACTIONS — restricted: farmer may accept a direct deal only before any offer exists */}
      {inquiry.status === 'PENDING' && !activeOffer && !acceptedOffer && !transaction && (
        <div className="card p-4 flex flex-wrap items-center justify-between gap-3 bg-gray-50 border border-gray-200">
          <span className="text-xs font-bold text-gray-600">Inquiry Actions:</span>
          <div className="flex flex-wrap gap-2">
            {isFarmer && (
              <>
                <button onClick={() => handleUpdateStatus('ACCEPTED')} className="btn-primary btn-sm text-xs">Accept Deal</button>
                <button onClick={() => handleUpdateStatus('DECLINED')} className="btn-ghost btn-sm text-red-600 text-xs">Decline</button>
              </>
            )}
            {!isFarmer && (
              <span className="text-xs text-gray-500">Waiting for {otherPartyName} to respond. You can chat below or make a structured offer.</span>
            )}
          </div>
        </div>
      )}

      {/* ✅ CHAT MESSAGES with translation */}
      <div className="card p-5 flex flex-col" style={{ height: 440 }}>
        <div className="flex items-center justify-between mb-3 border-b border-gray-100 pb-3">
          <h3 className="font-bold text-gray-900 text-sm">💬 Chat with {otherPartyName}</h3>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">Translate:</span>
            <select
              className="text-xs border border-gray-200 rounded-lg px-2 py-1 bg-white text-gray-700"
              value={translateLang}
              onChange={(e) => {
                setTranslateLang(e.target.value);
                setTranslationErrors({});
              }}
            >
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {/* Initial inquiry message */}
          {inquiry.message && (
            <div className="flex flex-col items-start">
              <div className="bg-brand-50 border border-brand-100 text-gray-800 rounded-2xl rounded-tl-none p-3.5 max-w-[85%] text-sm">
                <p className="font-semibold text-[10px] text-brand-700 mb-1 uppercase tracking-wide">Initial Message</p>
                <p className="whitespace-pre-wrap break-words">
                  {translations['initial-message']?.targetLang === translateLang && !showOriginal['initial-message']
                    ? renderChatText(translations['initial-message'].text)
                    : renderChatText(inquiry.message)}
                </p>
              </div>
              {renderTranslationControls(
                'initial-message',
                inquiry.message,
                (inquiry.initiated_by === 'BUYER' && userRole === 'BUYER') || (inquiry.initiated_by === 'FARMER' && userRole === 'FARMER'),
              )}
            </div>
          )}

          {messages.map((m) => {
            const isMe = m.sender_user_id === user?.id;
            const msgKey = `msg-${m.id}`;
            const translated = translations[msgKey]?.targetLang === translateLang && !showOriginal[msgKey]
              ? translations[msgKey].text
              : m.body;
            return (
              <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                <div className={`rounded-2xl p-3.5 max-w-[85%] text-sm overflow-hidden ${
                  isMe ? 'bg-brand-600 text-white rounded-tr-none' : 'bg-gray-100 text-gray-800 rounded-tl-none'
                }`}>
                  {m.attachment_filename && (
                    imageUrls[m.id] ? (
                      <button
                        type="button"
                        onClick={() => setViewingImage({ id: m.id, name: m.original_filename || 'Shared image' })}
                        className="mb-2 block w-full max-w-[16rem] overflow-hidden rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400"
                        aria-label={`View ${m.original_filename || 'shared image'} larger`}
                      >
                        <img src={imageUrls[m.id]} alt={m.original_filename || 'Image shared in chat'} className="block h-auto max-h-64 w-full max-w-[16rem] object-contain" />
                      </button>
                    ) : (
                      <p role="status" className="mb-2 text-xs opacity-80">{imageLoadErrors[m.id] || 'Loading image…'}</p>
                    )
                  )}
                  {translated.trim() && <p className="whitespace-pre-wrap break-words">{renderChatText(translated)}</p>}
                </div>
                {renderTranslationControls(msgKey, m.body, isMe)}
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {inquiry.status !== 'DECLINED' && (
          <form onSubmit={handleSendReply} className="mt-3 pt-3 border-t border-gray-100 space-y-2">
            {selectedImage && (
              <div className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50 p-2.5">
                {previewUrl
                  ? <img src={previewUrl} alt="Selected image preview" className="h-20 w-20 rounded-lg object-cover" />
                  : <span className="flex h-20 w-20 items-center justify-center rounded-lg bg-gray-100 text-xs text-gray-500">Preview</span>}
                <div className="min-w-0 flex-1 text-xs text-gray-600">
                  <p className="break-all font-semibold">{selectedImage.name}</p>
                  <p>{(selectedImage.size / (1024 * 1024)).toFixed(2)} MB</p>
                  {submittingReply && <p role="status" className="mt-1 text-brand-700">Uploading image…</p>}
                  {uploadFailed && !submittingReply && <p role="status" className="mt-1 text-red-700">Upload failed. Your image and caption are still here.</p>}
                </div>
                <button
                  type="button"
                  disabled={submittingReply}
                  onClick={() => {
                    setSelectedImage(null);
                    setUploadFailed(false);
                    if (imageInputRef.current) imageInputRef.current.value = '';
                  }}
                  className="rounded-lg px-2 py-1 font-bold text-gray-600 hover:bg-white disabled:opacity-50"
                  aria-label="Remove selected image"
                >
                  Remove
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleSelectImage}
                disabled={submittingReply}
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                disabled={submittingReply || Boolean(selectedImage)}
                className="btn-secondary btn-sm shrink-0 px-3"
                aria-label="Attach an image"
                title="Attach an image"
              >
                📎
              </button>
              <textarea
                rows={2}
                className="input min-w-0 flex-1 py-2.5"
                placeholder={selectedImage ? 'Add a caption (optional)…' : 'Type a message or select an image…'}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                disabled={submittingReply}
              />
              <button type="submit" disabled={submittingReply || (!reply.trim() && !selectedImage)} className="btn-primary btn-sm shrink-0 px-4">
                {submittingReply ? 'Sending…' : uploadFailed ? 'Retry upload' : 'Send'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Review Section */}
      {dealAgreed && (
        <div className="card p-6 bg-brand-50/50">
          <h2 className="text-base font-bold text-gray-900 mb-2">Rate This Trade Partner</h2>
          {myReview || reviewSubmitted ? (
            <p className="text-sm text-emerald-700 font-semibold">✓ You have already submitted your review for this transaction. Thank you!</p>
          ) : (
            <form onSubmit={handleSubmitReview} className="space-y-4">
              <div>
                <label className="label">Rating</label>
                <div className="flex gap-2 text-2xl">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button type="button" key={s} onClick={() => setRating(s)} className={s <= rating ? 'text-amber-400' : 'text-gray-300'}>★</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="label">Feedback (Optional)</label>
                <textarea rows={2} className="input" value={reviewText} onChange={(e) => setReviewText(e.target.value)} placeholder="Produce quality, farmer responsiveness, timely delivery..." />
              </div>
              <button type="submit" disabled={submittingReview} className="btn-primary btn-sm">Submit Review</button>
            </form>
          )}
        </div>
      )}

      {/* Offer Modal */}
      {offerOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4">
          <div className="card w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4 border-b pb-3">
              <h2 className="text-lg font-black text-gray-900">Make a Price Offer</h2>
              <button onClick={() => setOfferOpen(false)} className="text-gray-400 hover:text-gray-700">✕</button>
            </div>
            <ErrorBanner message={error} />
            <form onSubmit={handleCreateOffer} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Quantity <span className="text-red-500">*</span></label>
                  <input required type="number" min="0.1" step="0.1" className="input" value={offerForm.quantity} onChange={(e) => setOfferForm({ ...offerForm, quantity: e.target.value })} placeholder="e.g. 10" />
                </div>
                <div>
                  <label className="label">Unit</label>
                  <select className="input" value={offerForm.unit} onChange={(e) => setOfferForm({ ...offerForm, unit: e.target.value })}>
                    {['quintal', 'kg', 'tonne', 'bag'].map((u) => <option key={u}>{u}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Offered Price (₹) <span className="text-red-500">*</span></label>
                  <input required type="number" min="1" className="input" value={offerForm.offered_price} onChange={(e) => setOfferForm({ ...offerForm, offered_price: e.target.value })} placeholder="e.g. 2200" />
                </div>
                <div>
                  <label className="label">Price Unit</label>
                  <input className="input" value={offerForm.price_unit} onChange={(e) => setOfferForm({ ...offerForm, price_unit: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">Proposed Delivery Date</label>
                <input type="date" className="input" value={offerForm.delivery_date} onChange={(e) => setOfferForm({ ...offerForm, delivery_date: e.target.value })} />
              </div>
              <div>
                <label className="label">Notes / Conditions</label>
                <textarea rows={2} className="input" value={offerForm.notes} onChange={(e) => setOfferForm({ ...offerForm, notes: e.target.value })} placeholder="Any delivery terms, quality conditions..." />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={submittingOffer} className="btn-primary flex-1 font-bold">
                  {submittingOffer ? 'Sending Offer...' : 'Submit Offer'}
                </button>
                <button type="button" onClick={() => setOfferOpen(false)} className="btn-ghost">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingImage && imageUrls[viewingImage.id] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image viewer"
          onClick={() => setViewingImage(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-3 sm:p-8"
        >
          <button
            type="button"
            onClick={() => setViewingImage(null)}
            className="absolute right-3 top-3 rounded-full bg-white/15 px-4 py-2 text-lg font-bold text-white hover:bg-white/25"
            aria-label="Close image viewer"
          >
            ×
          </button>
          <img
            src={imageUrls[viewingImage.id]}
            alt={viewingImage.name}
            onClick={(event) => event.stopPropagation()}
            className="max-h-[90dvh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}

    </div>
  );
}
