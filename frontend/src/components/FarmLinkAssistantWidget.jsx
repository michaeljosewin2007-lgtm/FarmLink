import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  createSupportCase, getAssistantConfig, getAssistantLanguage, getInquiryDetail,
  sendAssistantMessage, setAssistantLanguage,
} from '../services/api';
import { useAuth } from '../hooks/useAuth.jsx';

const GENERAL_SUGGESTIONS = [
  'How does FarmLink work?',
  'How do I list my crop?',
  'How do I find buyers?',
  'How do I contact the other party?',
  'How do I share crop photos?',
  'How do I share a location?',
  'How do I negotiate with the other party?',
  'How do I share a product or document link?',
  'How do I report suspicious messages?',
  'Report a Problem',
];

const TRANSACTION_SUGGESTIONS = [
  'How do I contact the other party?',
  'How do I share crop photos?',
  'How do I share a location?',
  'How do I negotiate with the other party?',
  'How do I share a product or document link?',
  'How do I report suspicious messages?',
  'Report a Problem',
];

const CATEGORIES = [
  'PAYMENT', 'TRANSPORT', 'PICKUP', 'DELIVERY', 'QUALITY',
  'QUANTITY', 'COMMUNICATION', 'ACCOUNT', 'TECHNICAL', 'OTHER',
];

function getPageContext(pathname) {
  if (pathname === '/') return 'home';
  if (/^\/marketplace\/\d+/.test(pathname)) return 'listing';
  if (pathname === '/marketplace') return 'marketplace';
  if (pathname.startsWith('/requirements')) return 'requirements';
  if (pathname.startsWith('/market-prices')) return 'market_prices';
  if (pathname.startsWith('/inquiries/')) return 'inquiry';
  if (pathname.startsWith('/admin/')) return 'admin';
  if (/^\/(farmer|buyer)\/(dashboard|listings|requirements|inquiries|saved)/.test(pathname)) return 'dashboard';
  if (pathname.endsWith('/profile') || pathname.startsWith('/farmers/')) return 'profile';
  return 'other';
}

export default function FarmLinkAssistantWidget() {
  const { user } = useAuth();
  const location = useLocation();
  const [configState, setConfigState] = useState('checking');
  const [languages, setLanguages] = useState([]);
  const [language, setLanguage] = useState('en');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [transactionId, setTransactionId] = useState(null);
  const [contextInquiryId, setContextInquiryId] = useState(null);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState('');
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportCategory, setSupportCategory] = useState('OTHER');
  const [supportDescription, setSupportDescription] = useState('');
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const endRef = useRef(null);
  const inquiryMatch = location.pathname.match(/^\/inquiries\/(\d+)\/?$/);
  const inquiryId = inquiryMatch ? inquiryMatch[1] : null;
  const pageContext = getPageContext(location.pathname);
  const activeTransactionId = inquiryId && contextInquiryId === inquiryId ? transactionId : null;
  const contextPending = Boolean(inquiryId && (contextInquiryId !== inquiryId || contextLoading));
  const contextKey = activeTransactionId
    ? `transaction:${activeTransactionId}`
    : inquiryId ? `inquiry:${inquiryId}` : `page:${location.pathname}`;

  useEffect(() => {
    let current = true;
    setContextInquiryId(inquiryId);
    setTransactionId(null);
    setContextError('');
    setContextLoading(Boolean(inquiryId));
    if (!inquiryId) return () => { current = false; };

    getInquiryDetail(inquiryId)
      .then((response) => {
        if (current) setTransactionId(response.data?.transaction?.id || null);
      })
      .catch(() => {
        if (current) setContextError('Trade details could not be loaded. Open the inquiry again or retry in a moment.');
      })
      .finally(() => {
        if (current) setContextLoading(false);
      });

    return () => { current = false; };
  }, [inquiryId, user?.id]);

  useEffect(() => {
    let current = true;
    Promise.allSettled([getAssistantConfig(), getAssistantLanguage()])
      .then(([configResult, languageResult]) => {
        if (!current) return;
        if (configResult.status === 'fulfilled') {
          setLanguages(configResult.value.data.languages || []);
          setConfigState(configResult.value.data.configured ? 'ready' : 'unconfigured');
        } else {
          setConfigState('error');
        }
        if (languageResult.status === 'fulfilled' && languageResult.value.data?.assistant_lang) {
          setLanguage(languageResult.value.data.assistant_lang);
        }
      });
    return () => { current = false; };
  }, [user?.id]);

  useEffect(() => {
    setMessages([]);
    setError('');
    setSupportOpen(false);
  }, [contextKey]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, sending, supportOpen]);

  async function retryConfiguration() {
    setConfigState('checking');
    try {
      const [config, preference] = await Promise.all([getAssistantConfig(), getAssistantLanguage()]);
      setLanguages(config.data.languages || []);
      setConfigState(config.data.configured ? 'ready' : 'unconfigured');
      if (preference.data?.assistant_lang) setLanguage(preference.data.assistant_lang);
    } catch {
      setConfigState('error');
    }
  }

  async function ask(text) {
    const question = text?.trim();
    if (!question || sending || configState !== 'ready' || contextPending || contextError || supportOpen) return;
    const previousMessages = messages;
    const nextMessages = [...previousMessages, { role: 'user', text: question }];
    setError('');
    setMessages(nextMessages);
    setInput('');
    setSending(true);
    try {
      const response = await sendAssistantMessage({
        message: question,
        transactionId: activeTransactionId || undefined,
        pageContext,
        language,
        history: previousMessages.slice(-8).map((item) => ({
          role: item.role === 'user' ? 'user' : 'assistant',
          text: item.text,
        })),
      });
      setMessages((current) => [...current, { role: 'assistant', text: response.data.reply }]);
    } catch (requestError) {
      setMessages(previousMessages);
      setInput(question);
      const code = requestError?.response?.data?.errorCode || 'AI_BACKEND_UNREACHABLE';
      const message = requestError?.response?.data?.error || 'The assistant could not reach the FarmLink backend. You can continue using FarmLink normally.';
      setError(`${code}: ${message}`);
      if (requestError?.response?.data?.unconfigured) setConfigState('unconfigured');
    } finally {
      setSending(false);
    }
  }

  async function changeLanguage(code) {
    const previousLanguage = language;
    setError('');
    setLanguage(code);
    try {
      await setAssistantLanguage(code);
    } catch {
      setLanguage(previousLanguage);
      setError('Could not save your assistant language. Please try again.');
    }
  }

  async function submitSupportCase(event) {
    event.preventDefault();
    if (supportDescription.trim().length < 10 || supportSubmitting) return;
    setSupportSubmitting(true);
    setError('');
    try {
      await createSupportCase({
        category: supportCategory,
        description: supportDescription.trim(),
        transaction_id: activeTransactionId || undefined,
      });
      setSupportOpen(false);
      setSupportDescription('');
      setMessages((current) => [...current, { role: 'assistant', text: 'Your support case was submitted. Our team will review it.' }]);
    } catch (requestError) {
      setError(requestError?.response?.data?.error || 'Could not submit your support case. Please try again.');
    } finally {
      setSupportSubmitting(false);
    }
  }

  if (!user || ['/login', '/register', '/auth/google/onboarding'].includes(location.pathname)) return null;

  const suggestions = activeTransactionId ? TRANSACTION_SUGGESTIONS : GENERAL_SUGGESTIONS;
  const unavailableMessage = configState === 'unconfigured'
    ? 'The assistant is not configured. Ask an administrator to set GEMINI_API_KEY in the backend environment.'
    : 'The assistant could not be reached. Check the backend connection and try again.';

  return (
    <div className="fixed inset-x-3 bottom-[5.5rem] z-40 flex flex-col items-end gap-3 sm:inset-x-auto sm:bottom-6 sm:right-6">
      {open && (
        <section
          aria-label="FarmLink Assistant"
          aria-modal="false"
          className="flex h-[min(38rem,calc(100dvh-7rem))] w-full max-w-[25rem] flex-col overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-2xl sm:w-[25rem]"
        >
          <header className="flex shrink-0 items-center justify-between gap-3 bg-indigo-700 px-4 py-3 text-white">
            <div>
              <h2 className="font-black">🤖 FarmLink Assistant</h2>
              <p className="text-[11px] text-indigo-100">
                {activeTransactionId ? `Trade #${activeTransactionId}` : 'FarmLink help'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close FarmLink Assistant"
              className="flex h-10 w-10 items-center justify-center rounded-full text-xl hover:bg-indigo-600"
            >
              ×
            </button>
          </header>

          {supportOpen ? (
            <form onSubmit={submitSupportCase} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-gray-900">Report a Problem</h3>
                <button type="button" onClick={() => setSupportOpen(false)} className="text-sm font-semibold text-indigo-700">Back to chat</button>
              </div>
              {activeTransactionId && (
                <p className="rounded-lg border bg-gray-50 px-3 py-2 text-xs text-gray-600">
                  This case will include Trade #{activeTransactionId}. The backend will verify access.
                </p>
              )}
              <label className="text-xs font-bold text-gray-700">
                Issue category
                <select className="input mt-1" value={supportCategory} onChange={(event) => setSupportCategory(event.target.value)}>
                  {CATEGORIES.map((category) => <option key={category} value={category}>{category.replace(/_/g, ' ')}</option>)}
                </select>
              </label>
              <label className="text-xs font-bold text-gray-700">
                Describe the problem
                <textarea
                  required
                  minLength={10}
                  rows={5}
                  className="input mt-1"
                  value={supportDescription}
                  onChange={(event) => setSupportDescription(event.target.value)}
                  placeholder="Tell our team what happened."
                />
              </label>
              {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
              <button type="submit" disabled={supportSubmitting || supportDescription.trim().length < 10} className="btn-primary mt-auto w-full">
                {supportSubmitting ? 'Submitting…' : 'Submit Support Case'}
              </button>
            </form>
          ) : (
            <>
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-gray-100 px-3 py-2">
                <label htmlFor="assistant-language" className="text-xs font-semibold text-gray-600">Assistant language</label>
                <select
                  id="assistant-language"
                  value={language}
                  onChange={(event) => changeLanguage(event.target.value)}
                  disabled={configState !== 'ready'}
                  className="max-w-40 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-700"
                >
                  {(languages.length ? languages : [{ code: 'en', name: 'English' }]).map((item) => (
                    <option key={item.code} value={item.code}>{item.name}</option>
                  ))}
                </select>
              </div>

              {configState !== 'ready' ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-5 text-center">
                  {configState === 'checking' ? (
                    <p className="text-sm text-gray-500">Connecting to the assistant…</p>
                  ) : (
                    <>
                      <p className="text-sm text-gray-600">{unavailableMessage}</p>
                      <button type="button" onClick={retryConfiguration} className="btn-secondary btn-sm">Retry connection</button>
                      {activeTransactionId && <button type="button" onClick={() => setSupportOpen(true)} className="btn-secondary btn-sm">Report a Problem</button>}
                    </>
                  )}
                </div>
              ) : (
                <>
                  <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3">
                    {contextPending && <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700">Loading your trade details…</p>}
                    {contextError && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{contextError} Refresh the page to retry.</p>}
                    {!messages.length && !contextPending && (
                      <div className="flex flex-wrap gap-1.5">
                        {suggestions.map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => suggestion === 'Report a Problem' ? (setError(''), setSupportOpen(true)) : ask(suggestion)}
                            disabled={sending}
                            className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-2 text-left text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    )}
                    {messages.map((item, index) => (
                      <div key={`${index}-${item.role}`} className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <p className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${
                          item.role === 'user'
                            ? 'rounded-tr-none bg-indigo-700 text-white'
                            : 'rounded-tl-none border border-gray-100 bg-gray-50 text-gray-800'
                        }`}>
                          {item.text}
                        </p>
                      </div>
                    ))}
                    {sending && <p className="text-xs text-gray-500" role="status">Assistant is thinking…</p>}
                    <div ref={endRef} />
                  </div>

                  {error && <p role="alert" className="mx-3 mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
                  <form
                    onSubmit={(event) => { event.preventDefault(); ask(input); }}
                    className="flex shrink-0 gap-2 border-t border-gray-100 p-3"
                  >
                    <input
                      aria-label="Ask FarmLink Assistant"
                      className="input min-w-0 flex-1 py-2 text-sm"
                      placeholder={activeTransactionId ? 'Ask about this trade…' : 'Ask FarmLink anything…'}
                      value={input}
                      onChange={(event) => setInput(event.target.value)}
                      disabled={sending || contextPending || Boolean(contextError)}
                      maxLength={2000}
                    />
                    <button type="submit" disabled={sending || contextPending || Boolean(contextError) || !input.trim()} className="btn-primary btn-sm px-4">
                      {sending ? '…' : 'Send'}
                    </button>
                  </form>
                  <p className="px-3 pb-2 text-[10px] text-gray-400">
                    FarmLink connects you; agree payment and transport directly with the other party.
                  </p>
                </>
              )}
            </>
          )}
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((isOpen) => !isOpen)}
        aria-label={open ? 'Close FarmLink Assistant' : 'Open FarmLink Assistant'}
        aria-expanded={open}
        className="relative flex h-14 w-14 items-center justify-center rounded-full bg-indigo-700 text-2xl text-white shadow-xl ring-2 ring-white transition hover:bg-indigo-800 focus:outline-none focus:ring-4 focus:ring-indigo-300 sm:h-16 sm:w-16"
      >
        <span aria-hidden="true">{open ? '×' : '🤖'}</span>
        {!open && <span className="absolute right-1 top-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-400" aria-hidden="true" />}
      </button>
    </div>
  );
}
