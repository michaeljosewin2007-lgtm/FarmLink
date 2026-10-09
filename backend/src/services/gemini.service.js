const DEFAULT_MODEL = 'gemini-3.5-flash';
const API_TIMEOUT_MS = 20000;

function getModel() {
  return process.env.GEMINI_MODEL || DEFAULT_MODEL;
}

function isConfigured() {
  return Boolean(process.env.GEMINI_API_KEY);
}

function providerError(code, diagnostics = {}) {
  const error = new Error(code);
  error.code = code;
  Object.assign(error, diagnostics);
  return error;
}

function getRetryAfterSeconds(data) {
  const retryInfo = data?.error?.details?.find((detail) => detail['@type']?.endsWith('.RetryInfo'));
  const retryDelay = retryInfo?.retryDelay;
  if (typeof retryDelay === 'string') {
    const match = retryDelay.match(/^(\d+(?:\.\d+)?)s$/);
    if (match) return Math.ceil(Number(match[1]));
  }
  const message = String(data?.error?.message || '');
  const match = message.match(/retry in\s+((?:\d+h)?(?:\d+m)?(?:\d+(?:\.\d+)?s)?)/i);
  if (!match || !match[1]) return null;
  const duration = match[1].match(/(\d+(?:\.\d+)?)(h|m|s)/gi) || [];
  const seconds = duration.reduce((total, part) => {
    const [, value, unit] = part.match(/^(\d+(?:\.\d+)?)(h|m|s)$/i);
    return total + Number(value) * (unit.toLowerCase() === 'h' ? 3600 : unit.toLowerCase() === 'm' ? 60 : 1);
  }, 0);
  return seconds > 0 ? Math.ceil(seconds) : null;
}

function quotaDetails(data) {
  const quotaFailure = data?.error?.details?.find((detail) => detail['@type']?.endsWith('.QuotaFailure'));
  const violation = quotaFailure?.violations?.[0];
  const metric = typeof violation?.quotaMetric === 'string' ? violation.quotaMetric : '';
  const limit = Number(violation?.quotaValue);
  const retryAfterSeconds = getRetryAfterSeconds(data);
  return {
    quotaMetric: /^[\w./-]+$/.test(metric) ? metric : undefined,
    quotaLimit: Number.isFinite(limit) && limit > 0 ? limit : undefined,
    retryAfterSeconds: retryAfterSeconds || undefined,
    exhausted: /quota exceeded|exceeded your current quota/i.test(data?.error?.message || ''),
  };
}

function classifyProviderError(status, providerStatus, data) {
  const message = String(data?.error?.message || '');
  if (
    status === 401
    || providerStatus === 'UNAUTHENTICATED'
    || providerStatus === 'API_KEY_INVALID'
    || /API_KEY_INVALID|API key.*(?:invalid|not valid)|invalid API key/i.test(message)
  ) {
    return { code: 'AI_AUTH_FAILED' };
  }
  if (status === 403 || providerStatus === 'PERMISSION_DENIED') return { code: 'AI_PERMISSION_DENIED' };
  if (status === 404 || providerStatus === 'NOT_FOUND') return { code: 'AI_MODEL_UNAVAILABLE' };
  if (status === 429 || providerStatus === 'RESOURCE_EXHAUSTED') {
    const quota = quotaDetails(data);
    return {
      code: quota.exhausted ? 'AI_QUOTA_EXHAUSTED' : 'AI_RATE_LIMITED',
      ...quota,
    };
  }
  if (status === 408 || status === 504) return { code: 'AI_TIMEOUT' };
  if (status >= 500) return { code: 'AI_PROVIDER_ERROR' };
  if (status === 400) return { code: 'AI_BAD_REQUEST' };
  return { code: 'AI_PROVIDER_ERROR' };
}

function logFailure({ code, model, durationMs, httpStatus, providerCode, quotaMetric, quotaLimit }) {
  console.error('[FarmLink Gemini]', JSON.stringify({
    code,
    model,
    durationMs,
    httpStatus,
    providerCode,
    quotaMetric,
    quotaLimit,
  }));
}

function errorHttpStatus(code) {
  if (code === 'AI_NOT_CONFIGURED') return 503;
  if (code === 'AI_RATE_LIMITED' || code === 'AI_QUOTA_EXHAUSTED') return 429;
  if (code === 'AI_TIMEOUT') return 504;
  return 502;
}

async function generateContent({ systemPrompt, contents, generationConfig = {} }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw providerError('AI_NOT_CONFIGURED');

  const model = getModel().replace(/^models\//, '');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  const startedAt = Date.now();

  try {
    let response;
    try {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig,
        }),
      });
    } catch (error) {
      const code = error.name === 'AbortError' ? 'AI_TIMEOUT' : 'AI_NETWORK_ERROR';
      logFailure({ code, model, durationMs: Date.now() - startedAt });
      throw providerError(code);
    }

    let data;
    try {
      data = await response.json();
    } catch (error) {
      const code = error.name === 'AbortError' ? 'AI_TIMEOUT' : 'AI_MALFORMED_RESPONSE';
      logFailure({ code, model, durationMs: Date.now() - startedAt, httpStatus: response.status });
      throw providerError(code);
    }

    if (!response.ok) {
      const providerStatus = data?.error?.status || '';
      const diagnostic = classifyProviderError(response.status, providerStatus, data);
      logFailure({
        ...diagnostic,
        model,
        durationMs: Date.now() - startedAt,
        httpStatus: response.status,
        providerCode: providerStatus || undefined,
      });
      throw providerError(diagnostic.code, {
        httpStatus: response.status,
        providerCode: providerStatus || undefined,
        retryAfterSeconds: diagnostic.retryAfterSeconds,
      });
    }

    const text = data?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text)
      .filter((part) => typeof part === 'string' && part.length > 0)
      .join('\n');
    if (!text) {
      logFailure({ code: 'AI_MALFORMED_RESPONSE', model, durationMs: Date.now() - startedAt, httpStatus: response.status });
      throw providerError('AI_MALFORMED_RESPONSE');
    }
    return text;
  } finally {
    clearTimeout(timeout);
  }
}

function formatRetryAfter(retryAfterSeconds) {
  const seconds = Number(retryAfterSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.ceil((seconds % 3600) / 60);
  if (hours) return ` Estimated quota reset: about ${hours}h ${minutes}m.`;
  if (minutes) return ` Estimated quota reset: about ${minutes} minutes.`;
  return ` Estimated quota reset: about ${Math.ceil(seconds)} seconds.`;
}

function friendlyProviderError(code, retryAfterSeconds) {
  switch (code) {
    case 'AI_NOT_CONFIGURED':
      return 'The assistant is not configured. Set GEMINI_API_KEY in the backend environment and restart the server.';
    case 'AI_AUTH_FAILED':
      return 'The assistant credentials are not accepted. Ask an administrator to check GEMINI_API_KEY on the server.';
    case 'AI_PERMISSION_DENIED':
      return 'The Gemini API key does not have permission to use this service. Ask an administrator to check the Google AI project settings.';
    case 'AI_MODEL_UNAVAILABLE':
      return 'The assistant model is unavailable. Ask an administrator to check GEMINI_MODEL on the server.';
    case 'AI_RATE_LIMITED':
      return 'The assistant is busy right now. Please try again in a minute.';
    case 'AI_QUOTA_EXHAUSTED':
      return `The Gemini API quota for this project is exhausted. Check Google AI usage and billing; wait for quota reset or request more quota.${formatRetryAfter(retryAfterSeconds)}`;
    case 'AI_TIMEOUT':
      return 'The assistant took too long to respond. Please try again.';
    case 'AI_NETWORK_ERROR':
      return 'The assistant could not connect right now. Check your connection and try again.';
    case 'AI_BAD_REQUEST':
    case 'AI_MALFORMED_RESPONSE':
      return 'The assistant could not process that request. Please try again.';
    default:
      return 'The FarmLink Assistant is unavailable right now. You can continue using FarmLink normally.';
  }
}

module.exports = {
  DEFAULT_MODEL, getModel, isConfigured, generateContent, friendlyProviderError, errorHttpStatus,
  classifyProviderError, quotaDetails, formatRetryAfter,
};
