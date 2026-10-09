const test = require('node:test');
const assert = require('node:assert/strict');
const { generateContent, classifyProviderError, quotaDetails, friendlyProviderError } = require('../src/services/gemini.service');
const { callGemini } = require('../src/services/assistant.service');
const { translateText, getTranslationError } = require('../src/services/translation.service');

test('Gemini requests and translations handle credentials, failures, caching, and literal values safely', async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;
  const previousFetch = global.fetch;
  process.env.GEMINI_API_KEY = 'test-key-not-for-network';
  process.env.GEMINI_MODEL = 'test-model';

  try {
    await t.test('sends the key only in the backend header and parses model text', async () => {
      let request;
      global.fetch = async (url, options) => {
        request = { url, options };
        return {
          ok: true,
          status: 200,
          json: async () => ({ candidates: [{ content: { parts: [{ text: 'hello' }] } }] }),
        };
      };

      assert.equal(await generateContent({ systemPrompt: 'Translate.', contents: [] }), 'hello');
      assert.equal(request.options.headers['x-goog-api-key'], 'test-key-not-for-network');
      assert.equal(request.url.includes('test-key-not-for-network'), false);
    });

    await t.test('returns unchanged text without provider calls when languages match', async () => {
      global.fetch = async () => { throw new Error('Provider must not be called'); };
      const result = await translateText('வணக்கம்', 'ta', 'ta');
      assert.equal(result.translated, 'வணக்கம்');
      assert.equal(result.unchanged, true);
    });

    await t.test('translates through Gemini, restores protected values, and caches success', async () => {
      let calls = 0;
      let providerText = '';
      global.fetch = async (_url, options) => {
        calls += 1;
        const request = JSON.parse(options.body);
        providerText = request.contents[0].parts[0].text;
        return {
          ok: true,
          status: 200,
          json: async () => ({ candidates: [{ content: { parts: [{ text: providerText.replace('Pay', 'Paid') }] } }] }),
        };
      };

      const source = 'Pay UTR12345 on 4 Oct 2026: ₹3,500\\nQuantity 10 quintal';
      const first = await translateText(source, 'hi', 'en');
      const second = await translateText(source, 'hi', 'en');
      assert.equal(first.translated, 'Paid UTR12345 on 4 Oct 2026: ₹3,500\\nQuantity 10 quintal');
      assert.equal(first.original, source);
      assert.deepEqual(second, first);
      assert.equal(calls, 1);
      assert.equal(providerText.includes('UTR12345'), false);
      assert.equal(providerText.includes('3,500'), false);
    });

    await t.test('preserves HTTP and HTTPS URLs byte-for-byte during caption translation', async () => {
      let providerText = '';
      global.fetch = async (_url, options) => {
        providerText = JSON.parse(options.body).contents[0].parts[0].text;
        return {
          ok: true,
          status: 200,
          json: async () => ({ candidates: [{ content: { parts: [{ text: providerText }] } }] }),
        };
      };
      const source = 'Crop details https://example.com/crops/rice?grade=A and https://maps.example.test/place.';
      const result = await translateText(source, 'ta', 'en', 'url-translation-1');
      assert.doesNotMatch(providerText, /https?:\/\//);
      assert.equal(result.translated, source);
      assert.equal(result.original, source);
    });

    await t.test('does not cache a provider failure as a translation', async () => {
      let calls = 0;
      global.fetch = async () => {
        calls += 1;
        return {
          ok: false,
          status: 429,
          json: async () => ({ error: { status: 'RESOURCE_EXHAUSTED', message: 'quota' } }),
        };
      };

      await assert.rejects(translateText('Unique uncached phrase one', 'ta', 'en'), { code: 'AI_RATE_LIMITED' });
      await assert.rejects(translateText('Unique uncached phrase one', 'ta', 'en'), { code: 'AI_RATE_LIMITED' });
      assert.equal(calls, 2);
    });

    await t.test('classifies invalid credentials without returning provider details', async () => {
      global.fetch = async () => ({
        ok: false,
        status: 403,
        json: async () => ({ error: { status: 'PERMISSION_DENIED', message: 'credential details must stay private' } }),
      });
      await assert.rejects(generateContent({ systemPrompt: 'test', contents: [] }), { code: 'AI_PERMISSION_DENIED' });
    });

    await t.test('classifies timeouts and network failures safely', async () => {
      global.fetch = async () => {
        const error = new Error('request aborted');
        error.name = 'AbortError';
        throw error;
      };
      await assert.rejects(generateContent({ systemPrompt: 'test', contents: [] }), { code: 'AI_TIMEOUT' });
      global.fetch = async () => { throw new TypeError('network unavailable'); };
      await assert.rejects(generateContent({ systemPrompt: 'test', contents: [] }), { code: 'AI_NETWORK_ERROR' });
    });

    await t.test('rejects malformed and empty provider responses', async () => {
      global.fetch = async () => ({
        ok: true,
        status: 200,
        json: async () => { throw new SyntaxError('invalid JSON'); },
      });
      await assert.rejects(generateContent({ systemPrompt: 'test', contents: [] }), { code: 'AI_MALFORMED_RESPONSE' });
      global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [] }) });
      await assert.rejects(generateContent({ systemPrompt: 'test', contents: [] }), { code: 'AI_MALFORMED_RESPONSE' });
    });

    await t.test('reports missing credentials without a network request', async () => {
      const configuredKey = process.env.GEMINI_API_KEY;
      process.env.GEMINI_API_KEY = '';
      global.fetch = async () => { throw new Error('Provider must not be called'); };
      try {
        await assert.rejects(generateContent({ systemPrompt: 'test', contents: [] }), { code: 'AI_NOT_CONFIGURED' });
      } finally {
        process.env.GEMINI_API_KEY = configuredKey;
      }
    });

    await t.test('distinguishes model errors, quota exhaustion, transient limits, and provider failures', async () => {
      assert.equal(classifyProviderError(401, 'UNAUTHENTICATED', {}).code, 'AI_AUTH_FAILED');
      assert.equal(classifyProviderError(400, 'INVALID_ARGUMENT', { error: { message: 'API key not valid. Please pass a valid API key.' } }).code, 'AI_AUTH_FAILED');
      assert.equal(classifyProviderError(404, 'NOT_FOUND', {}).code, 'AI_MODEL_UNAVAILABLE');
      assert.equal(classifyProviderError(403, 'PERMISSION_DENIED', {}).code, 'AI_PERMISSION_DENIED');
      assert.equal(classifyProviderError(503, 'UNAVAILABLE', {}).code, 'AI_PROVIDER_ERROR');
      assert.equal(classifyProviderError(429, 'RESOURCE_EXHAUSTED', { error: { message: 'Requests per minute limit reached.' } }).code, 'AI_RATE_LIMITED');

      const quotaResponse = {
        error: {
          message: 'You exceeded your current quota. Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20. Please retry in 10h35m37.067182745s.',
          details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaValue: '20' }] }],
        },
      };
      assert.equal(classifyProviderError(429, 'RESOURCE_EXHAUSTED', quotaResponse).code, 'AI_QUOTA_EXHAUSTED');
      assert.equal(quotaDetails(quotaResponse).quotaLimit, 20);
      assert.equal(quotaDetails(quotaResponse).retryAfterSeconds, 38138);
      assert.match(friendlyProviderError('AI_QUOTA_EXHAUSTED'), /quota.*exhausted/i);
      assert.doesNotMatch(friendlyProviderError('AI_QUOTA_EXHAUSTED'), /busy/i);
      assert.match(getTranslationError('AI_QUOTA_EXHAUSTED', 3600), /quota.*exhausted.*1h 0m/i);
      assert.match(getTranslationError('AI_RATE_LIMITED'), /busy/i);
    });

    await t.test('translation retries successfully after a failed attempt', async () => {
      let calls = 0;
      global.fetch = async () => {
        calls += 1;
        if (calls === 1) {
          return { ok: false, status: 503, json: async () => ({ error: { status: 'UNAVAILABLE', message: 'try again' } }) };
        }
        return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'வணக்கம் retry check' }] } }] }) };
      };
      const text = 'Unique retryable translation phrase';
      await assert.rejects(translateText(text, 'ta', 'en', 'retry-message-1'), { code: 'AI_PROVIDER_ERROR' });
      const result = await translateText(text, 'ta', 'en', 'retry-message-1');
      assert.equal(result.translated, 'வணக்கம் retry check');
      assert.equal(calls, 2);
    });

    await t.test('concurrent assistant and translations do not share response state or cache entries', async () => {
      global.fetch = async (_url, options) => {
        const request = JSON.parse(options.body);
        const prompt = request.system_instruction.parts[0].text;
        const input = request.contents[0].parts[0].text;
        const output = prompt.includes('FarmLink farmer-buyer chat')
          ? (prompt.includes('Hindi') ? 'हिंदी उत्तर' : 'தமிழ் மொழிபெயர்ப்பு')
          : 'FarmLink help response';
        const delay = prompt.includes('Hindi') ? 5 : 15;
        await new Promise((resolve) => setTimeout(resolve, delay));
        return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: output }] } }] }) };
      };
      const [assistant, tamil, hindi] = await Promise.all([
        callGemini('You are FarmLink support.', [], 'How do I find buyers?'),
        translateText('Unique concurrent text A', 'ta', 'en', 'chat-message-a'),
        translateText('Unique concurrent text B', 'hi', 'en', 'chat-message-b'),
      ]);
      assert.equal(assistant, 'FarmLink help response');
      assert.equal(tamil.translated, 'தமிழ் மொழிபெயர்ப்பு');
      assert.equal(hindi.translated, 'हिंदी उत्तर');
    });

    await t.test('consecutive assistant requests receive independent responses', async () => {
      let calls = 0;
      global.fetch = async () => {
        calls += 1;
        const answer = `assistant response ${calls}`;
        return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: answer }] } }] }) };
      };
      const first = await callGemini('FarmLink support.', [], 'First question.');
      const second = await callGemini('FarmLink support.', [], 'Second question.');
      assert.equal(first, 'assistant response 1');
      assert.equal(second, 'assistant response 2');
    });

    await t.test('translation cache distinguishes message identity and language', async () => {
      let calls = 0;
      global.fetch = async (_url, options) => {
        calls += 1;
        const prompt = JSON.parse(options.body).system_instruction.parts[0].text;
        const output = prompt.includes('Tamil') ? `ta ${calls}` : `hi ${calls}`;
        return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: output }] } }] }) };
      };
      const first = await translateText('Same words', 'ta', 'en', 'message-a');
      const sameTextDifferentMessage = await translateText('Same words', 'ta', 'en', 'message-b');
      const differentTarget = await translateText('Same words', 'hi', 'en', 'message-a');
      assert.equal(first.translated, 'ta 1');
      assert.equal(sameTextDifferentMessage.translated, 'ta 2');
      assert.equal(differentTarget.translated, 'hi 3');
      assert.equal(calls, 3);
    });

    await t.test('provider failure logs diagnostics without secrets', async () => {
      const priorKey = process.env.GEMINI_API_KEY;
      const priorConsoleError = console.error;
      const logs = [];
      process.env.GEMINI_API_KEY = 'never-log-this-secret';
      console.error = (...values) => logs.push(values.join(' '));
      global.fetch = async () => ({
        ok: false,
        status: 403,
        json: async () => ({ error: { status: 'PERMISSION_DENIED', message: 'sensitive provider detail' } }),
      });
      try {
        await assert.rejects(generateContent({ systemPrompt: 'test', contents: [] }), { code: 'AI_PERMISSION_DENIED' });
        assert.equal(logs.length, 1);
        assert.match(logs[0], /httpStatus/);
        assert.doesNotMatch(logs.join('\\n'), /never-log-this-secret|sensitive provider detail/);
      } finally {
        console.error = priorConsoleError;
        process.env.GEMINI_API_KEY = priorKey;
      }
    });
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
    global.fetch = previousFetch;
  }
});
