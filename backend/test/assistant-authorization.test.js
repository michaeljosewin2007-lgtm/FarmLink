const test = require('node:test');
const assert = require('node:assert/strict');

const controllerPath = require.resolve('../src/controllers/assistant.controller');
const dbPath = require.resolve('../src/database/db');
const assistantServicePath = require.resolve('../src/services/assistant.service');
const geminiServicePath = require.resolve('../src/services/gemini.service');

function replaceModule(modulePath, exports) {
  const previous = require.cache[modulePath];
  require.cache[modulePath] = {
    id: modulePath,
    filename: modulePath,
    loaded: true,
    exports,
    paths: [],
  };
  return () => {
    if (previous) require.cache[modulePath] = previous;
    else delete require.cache[modulePath];
  };
}

async function requestAssistantChat({ configured }) {
  let configuredChecks = 0;
  let geminiCalls = 0;
  const sqlCalls = [];
  const restorers = [
    replaceModule(dbPath, {
      prepare(sql) {
        sqlCalls.push(sql);
        return {
          get() {
            if (sql.includes('FROM transactions')) {
              return {
                id: 42,
                status: 'COMPLETED',
                crop_name: 'private crop name',
                quantity: 10,
                unit: 'quintal',
                quality_grade: 'Grade A',
                agreed_price: 2200,
                price_unit: 'per quintal',
                total_amount: 22000,
                farmer_user_id: 101,
                buyer_user_id: 202,
              };
            }
            throw new Error(`Unexpected database query: ${sql}`);
          },
        };
      },
    }),
    replaceModule(assistantServicePath, {
      ASSISTANT_LANGUAGES: [{ code: 'en', name: 'English' }],
      isConfigured() {
        configuredChecks += 1;
        return configured;
      },
      buildSystemPrompt() { return 'FarmLink assistant'; },
      buildTransactionContext() { throw new Error('Unauthorized transaction context must not be built.'); },
      async callGemini() {
        geminiCalls += 1;
        return 'provider response';
      },
      friendlyError() { return 'Assistant is not configured.'; },
    }),
    replaceModule(geminiServicePath, { errorHttpStatus: () => 503 }),
  ];

  delete require.cache[controllerPath];
  try {
    const { chat } = require(controllerPath);
    const response = {
      statusCode: 200,
      body: undefined,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    };
    let nextError;
    await chat({
      body: { message: 'Tell me the transaction details.', transactionId: 42 },
      user: { id: 303, role: 'FARMER' },
    }, response, (error) => { nextError = error; });
    if (nextError) throw nextError;
    return { response, configuredChecks, geminiCalls, sqlCalls };
  } finally {
    delete require.cache[controllerPath];
    for (const restore of restorers.reverse()) restore();
  }
}

test('non-participant transaction requests are denied before Gemini configuration or generation', async (t) => {
  for (const configured of [true, false]) {
    await t.test(`provider configured=${configured}`, async () => {
      const { response, configuredChecks, geminiCalls, sqlCalls } = await requestAssistantChat({ configured });
      assert.equal(response.statusCode, 403);
      assert.equal(response.body.error, 'You do not have access to this transaction.');
      assert.equal('reply' in response.body, false);
      assert.equal(JSON.stringify(response.body).includes('private crop name'), false);
      assert.equal(configuredChecks, 0);
      assert.equal(geminiCalls, 0);
      assert.equal(sqlCalls.length, 1);
      assert.match(sqlCalls[0], /FROM transactions/);
    });
  }
});
