const { generateContent, formatRetryAfter } = require('./gemini.service');

const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'ta', name: 'தமிழ் (Tamil)' },
  { code: 'hi', name: 'हिन्दी (Hindi)' },
  { code: 'te', name: 'తెలుగు (Telugu)' },
  { code: 'kn', name: 'ಕನ್ನಡ (Kannada)' },
  { code: 'ml', name: 'മലയാളം (Malayalam)' },
  { code: 'mr', name: 'मराठी (Marathi)' },
  { code: 'bn', name: 'বাংলা (Bengali)' },
];

const LANGUAGE_NAMES = Object.fromEntries(SUPPORTED_LANGUAGES.map(({ code, name }) => [code, name]));
const translationCache = new Map();
const CACHE_LIMIT = 500;
const DATE_PATTERNS = [
  /\b\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{2,4}\b/gi,
  /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,?\s+\d{2,4})?\b/gi,
];

function protectStructuredValues(text) {
  const protectedValues = [];
  let result = text;
  const protect = (value) => {
    let number = protectedValues.length + 1;
    let letters = '';
    while (number > 0) {
      number -= 1;
      letters = String.fromCharCode(65 + number % 26) + letters;
      number = Math.floor(number / 26);
    }
    const token = `FARMLINKLITERAL${letters}END`;
    protectedValues.push({ token, value });
    return token;
  };

  result = result.replace(/https?:\/\/[^\s<>"']+/gi, (url) => {
    const punctuation = url.match(/[.,!?;:]+$/)?.[0] || '';
    const value = punctuation ? url.slice(0, -punctuation.length) : url;
    return value ? `${protect(value)}${punctuation}` : url;
  });
  for (const pattern of DATE_PATTERNS) result = result.replace(pattern, protect);
  result = result.replace(/\b[A-Z0-9][A-Z0-9/_:-]*\d[A-Z0-9/_:-]*\b|\b\d[\d,]*(?:\.\d+)?\b/gi, protect);
  return { text: result, protectedValues };
}

function restoreStructuredValues(text, protectedValues) {
  let result = text;
  for (const { token, value } of protectedValues) {
    if (!result.includes(token)) {
      const error = new Error('Translation did not preserve a structured value.');
      error.code = 'TRANSLATION_FORMAT_ERROR';
      throw error;
    }
    result = result.replaceAll(token, value);
  }
  return result;
}

function getErrorCode(error) {
  if (error?.code) return error.code;
  return 'TRANSLATION_ERROR';
}

async function translateText(text, targetLang = 'en', sourceLang = 'auto', messageId = null) {
  if (typeof text !== 'string' || !text.trim()) {
    const error = new Error('Text is required.');
    error.code = 'INVALID_TEXT';
    throw error;
  }
  if (text.length > 2000) {
    const error = new Error('Text must be 2000 characters or fewer.');
    error.code = 'TEXT_TOO_LONG';
    throw error;
  }
  if (!LANGUAGE_NAMES[targetLang]) {
    const error = new Error('Unsupported target language.');
    error.code = 'UNSUPPORTED_LANGUAGE';
    throw error;
  }
  if (sourceLang !== 'auto' && !LANGUAGE_NAMES[sourceLang]) {
    const error = new Error('Unsupported source language.');
    error.code = 'UNSUPPORTED_LANGUAGE';
    throw error;
  }

  if (sourceLang === targetLang) {
    return { original: text, translated: text, sourceLang, targetLang, unchanged: true };
  }

  const cacheKey = JSON.stringify([messageId, text, sourceLang, targetLang]);
  if (translationCache.has(cacheKey)) return translationCache.get(cacheKey);

  const protectedText = protectStructuredValues(text);
  const sourceName = sourceLang === 'auto' ? 'the detected source language' : LANGUAGE_NAMES[sourceLang];
  const systemPrompt = `You translate individual FarmLink farmer-buyer chat messages accurately and naturally.
Translate from ${sourceName} into ${LANGUAGE_NAMES[targetLang]}.
Keep every FARMLINKLITERAL...END token exactly as written so the original number, identifier, price, quantity, date, UTR, or reference can be restored unchanged.
Preserve line breaks and ordinary message formatting. Do not add explanations, labels, quotation marks, or commentary.
If the message is already in ${LANGUAGE_NAMES[targetLang]}, return it unchanged.
Return only the translated message.`;
  const translatedText = await generateContent({
    systemPrompt,
    contents: [{ role: 'user', parts: [{ text: protectedText.text }] }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 1200, thinkingConfig: { thinkingBudget: 0 } },
  });
  const translated = restoreStructuredValues(translatedText.trim(), protectedText.protectedValues);
  if (!translated) {
    const error = new Error('The translation service returned an empty result.');
    error.code = 'EMPTY_RESPONSE';
    throw error;
  }

  const result = { original: text, translated, sourceLang, targetLang, isRealTime: true, unchanged: translated === text };
  translationCache.set(cacheKey, result);
  if (translationCache.size > CACHE_LIMIT) {
    translationCache.delete(translationCache.keys().next().value);
  }
  return result;
}

function getTranslationError(code, retryAfterSeconds) {
  switch (code) {
    case 'AI_NOT_CONFIGURED':
      return 'Translation is unavailable. Set GEMINI_API_KEY in the backend environment.';
    case 'AI_AUTH_FAILED':
      return 'Translation credentials are not accepted. Ask an administrator to check the backend configuration.';
    case 'AI_PERMISSION_DENIED':
      return 'The Gemini API key does not have permission to use this service. Ask an administrator to check the Google AI project settings.';
    case 'AI_MODEL_UNAVAILABLE':
      return 'Translation is temporarily unavailable because the configured AI model is unavailable.';
    case 'AI_RATE_LIMITED':
      return 'Translation is busy right now. Please try again shortly.';
    case 'AI_QUOTA_EXHAUSTED':
      return `The Gemini API quota for this project is exhausted. Check Google AI usage and billing; wait for quota reset or request more quota.${formatRetryAfter(retryAfterSeconds)}`;
    case 'AI_TIMEOUT':
    case 'AI_NETWORK_ERROR':
      return 'Translation could not connect right now. Check your connection and try again.';
    case 'AI_PROVIDER_ERROR':
      return 'The Gemini translation service returned a temporary error. Please try again later.';
    case 'INVALID_TEXT':
    case 'TEXT_TOO_LONG':
    case 'UNSUPPORTED_LANGUAGE':
      return code === 'TEXT_TOO_LONG' ? 'Messages must be 2000 characters or fewer to translate.' : 'Please choose a supported language and enter a message.';
    case 'AI_MALFORMED_RESPONSE':
      return 'The translation service returned an invalid response. The original message is unchanged.';
    case 'TRANSLATION_FORMAT_ERROR':
      return 'The translation could not safely preserve the message details. The original message is unchanged.';
    default:
      return 'Translation is unavailable right now. The original message has not been changed.';
  }
}

module.exports = {
  SUPPORTED_LANGUAGES,
  translateText,
  getErrorCode,
  getTranslationError,
};
