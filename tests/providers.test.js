import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, MODES, PROVIDERS } from '../src/shared/constants.js';
import { generateRewrite, testProviderConnection } from '../src/background/providers.js';

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
    text: async () => JSON.stringify(body)
  };
}

test('Smart Free Auto uses Chrome Built-in AI first when available', async () => {
  let fetchCalled = false;
  const res = await generateRewrite({
    mode: MODES.HUH,
    selectedText: 'Term structure inversion compresses bank net interest margins.',
    pageContext: { title: 'Yield Curves', pageText: 'Banks borrow short and lend long.' },
    settings: { ...DEFAULT_SETTINGS, provider: PROVIDERS.FREE_AUTO },
    builtinRunner: async () => ({
      text: 'When short-term rates exceed long-term rates, banks earn less on loans.',
      providerId: PROVIDERS.CHROME_BUILTIN,
      providerLabel: 'Chrome Built-in AI (Free)',
      model: 'gemini-nano'
    }),
    fetchImpl: async () => {
      fetchCalled = true;
      throw new Error('Should not have called fetch');
    }
  });

  assert.equal(fetchCalled, false);
  assert.equal(res.providerId, PROVIDERS.CHROME_BUILTIN);
  assert.match(res.text, /banks earn less/i);
});

test('Smart Free Auto falls back to Public Free endpoints when Built-in AI is unavailable', async () => {
  const attemptedUrls = [];
  const res = await generateRewrite({
    mode: MODES.DUH,
    selectedText: 'Long verbose text about HTTP 304 caching.',
    pageContext: { title: 'HTTP Caching', pageText: 'Cache-Control and ETag headers.' },
    settings: { ...DEFAULT_SETTINGS, provider: PROVIDERS.FREE_AUTO },
    builtinRunner: async () => {
      throw new Error('LanguageModel unavailable');
    },
    fetchImpl: async (url) => {
      attemptedUrls.push(url);
      if (attemptedUrls.length === 1) {
        return jsonResponse({ error: { message: 'Rate limited' } }, 429);
      }
      return jsonResponse({
        choices: [{ message: { content: 'Cache-Control + ETag enable local reuse and 304 revalidation.' } }]
      });
    }
  });

  assert.equal(attemptedUrls.length, 2);
  assert.equal(res.providerId, PROVIDERS.PUBLIC_FREE);
  assert.equal(res.text, 'Cache-Control + ETag enable local reuse and 304 revalidation.');
});

test('Gemini BYOK formats header auth and parses candidates cleanly', async () => {
  let capturedUrl = '';
  let capturedHeaders = null;

  const res = await generateRewrite({
    mode: MODES.HUH,
    selectedText: 'Indemnification caps liability at 12 months of fees.',
    pageContext: { title: 'SaaS Agreement', pageText: 'Section 9 covers IP.' },
    settings: {
      ...DEFAULT_SETTINGS,
      provider: PROVIDERS.GEMINI,
      apiKeys: { ...DEFAULT_SETTINGS.apiKeys, [PROVIDERS.GEMINI]: 'gem-test-key' },
      models: { ...DEFAULT_SETTINGS.models, [PROVIDERS.GEMINI]: 'gemini-2.5-flash' }
    },
    fetchImpl: async (url, init) => {
      capturedUrl = url;
      capturedHeaders = init.headers;
      return jsonResponse({
        candidates: [{ content: { parts: [{ text: 'The vendor will not owe more than one year of fees.' }] } }]
      });
    }
  });

  assert.match(capturedUrl, /gemini-2\.5-flash:generateContent$/);
  assert.equal(capturedHeaders['x-goog-api-key'], 'gem-test-key');
  assert.equal(res.providerLabel, 'Google Gemini');
  assert.match(res.text, /one year of fees/i);
});

test('Anthropic BYOK includes direct browser access header and parses content blocks', async () => {
  let capturedHeaders = null;

  const res = await generateRewrite({
    mode: MODES.DUH,
    selectedText: 'Verbose explanation of TLS handshakes.',
    pageContext: { title: 'Networking' },
    settings: {
      ...DEFAULT_SETTINGS,
      provider: PROVIDERS.ANTHROPIC,
      apiKeys: { ...DEFAULT_SETTINGS.apiKeys, [PROVIDERS.ANTHROPIC]: 'sk-ant-test' },
      models: { ...DEFAULT_SETTINGS.models, [PROVIDERS.ANTHROPIC]: 'claude-sonnet-4-5' }
    },
    fetchImpl: async (_url, init) => {
      capturedHeaders = init.headers;
      return jsonResponse({
        content: [{ type: 'text', text: 'TLS handshake negotiates cipher suite and authenticates server.' }]
      });
    }
  });

  assert.equal(capturedHeaders['x-api-key'], 'sk-ant-test');
  assert.equal(capturedHeaders['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(res.model, 'claude-sonnet-4-5');
  assert.match(res.text, /TLS handshake/);
});

test('Custom local Ollama endpoint works without an API key', async () => {
  let capturedHeaders = null;
  let capturedUrl = '';

  const testRes = await testProviderConnection(
    {
      ...DEFAULT_SETTINGS,
      provider: PROVIDERS.CUSTOM,
      customEndpointUrl: 'http://localhost:11434/v1/chat/completions',
      models: { ...DEFAULT_SETTINGS.models, [PROVIDERS.CUSTOM]: 'llama3.2' }
    },
    {
      fetchImpl: async (url, init) => {
        capturedUrl = url;
        capturedHeaders = init.headers;
        return jsonResponse({
          choices: [{ message: { content: 'Plants convert sunlight into chemical energy.' } }]
        });
      }
    }
  );

  assert.equal(capturedUrl, 'http://localhost:11434/v1/chat/completions');
  assert.equal(capturedHeaders.Authorization, undefined);
  assert.equal(testRes.ok, true);
  assert.equal(testRes.model, 'llama3.2');
});

test('Missing BYOK API key throws clear actionable error', async () => {
  await assert.rejects(
    () =>
      generateRewrite({
        mode: MODES.HUH,
        selectedText: 'Test passage',
        pageContext: {},
        settings: {
          ...DEFAULT_SETTINGS,
          provider: PROVIDERS.OPENAI,
          apiKeys: { ...DEFAULT_SETTINGS.apiKeys, [PROVIDERS.OPENAI]: '' }
        }
      }),
    /OpenAI API key is missing/i
  );
});
