import {
  PROVIDERS,
  PROVIDER_META,
  PUBLIC_FREE_ENDPOINTS,
  getContextBudgetForProvider
} from '../shared/constants.js';
import { formatPageContext } from '../shared/context.js';
import { buildRewritePrompts, sanitizeRewriteOutput } from '../shared/prompts.js';

const DEFAULT_TIMEOUT_MS = 35000;

async function fetchWithTimeout(fetchImpl, url, init, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readErrorBody(response) {
  try {
    const text = await response.text();
    if (!text) return `HTTP ${response.status}`;
    try {
      const json = JSON.parse(text);
      const msg =
        json?.error?.message ||
        json?.message ||
        (typeof json?.error === 'string' ? json.error : null);
      if (msg) return `HTTP ${response.status}: ${msg}`;
    } catch {
      // plain text error body
    }
    return `HTTP ${response.status}: ${text.slice(0, 220)}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}

function extractOpenAICompatibleText(data) {
  const choice = data?.choices?.[0];
  const content = choice?.message?.content ?? choice?.text ?? '';
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('')
      .trim();
  }
  return String(content || '').trim();
}

async function callOpenAICompatible({
  fetchImpl,
  url,
  apiKey,
  model,
  systemPrompt,
  userPrompt,
  extraHeaders = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
}) {
  const headers = {
    'Content-Type': 'application/json',
    ...extraHeaders
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const response = await fetchWithTimeout(
    fetchImpl,
    url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    },
    timeoutMs
  );

  if (!response.ok) {
    throw new Error(await readErrorBody(response));
  }

  const contentType = response.headers?.get?.('content-type') || '';
  if (contentType.includes('text/plain')) {
    const plain = (await response.text()).trim();
    if (!plain) throw new Error('Empty response from model.');
    return plain;
  }

  const data = await response.json();
  const text = extractOpenAICompatibleText(data);
  if (!text) {
    throw new Error('Model returned an empty response.');
  }
  return text;
}

async function callGemini({ fetchImpl, apiKey, model, systemPrompt, userPrompt, timeoutMs }) {
  if (!apiKey) {
    throw new Error('Google Gemini API key is missing. Add it in Huh? Duh! Settings.');
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const response = await fetchWithTimeout(
    fetchImpl,
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }]
          }
        ],
        generationConfig: {
          temperature: 0.3
        }
      })
    },
    timeoutMs
  );

  if (!response.ok) {
    throw new Error(await readErrorBody(response));
  }

  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts)
    ? parts
        .map((p) => p?.text || '')
        .join('')
        .trim()
    : '';
  if (!text) {
    const blockReason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason;
    throw new Error(
      blockReason
        ? `Gemini returned no text (${blockReason}).`
        : 'Gemini returned an empty response.'
    );
  }
  return text;
}

async function callAnthropic({ fetchImpl, apiKey, model, systemPrompt, userPrompt, timeoutMs }) {
  if (!apiKey) {
    throw new Error('Anthropic API key is missing. Add it in Huh? Duh! Settings.');
  }
  const response = await fetchWithTimeout(
    fetchImpl,
    'https://api.anthropic.com/v1/messages',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model,
        max_tokens: 1400,
        temperature: 0.3,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }]
      })
    },
    timeoutMs
  );

  if (!response.ok) {
    throw new Error(await readErrorBody(response));
  }

  const data = await response.json();
  const text = Array.isArray(data?.content)
    ? data.content
        .filter((b) => b?.type === 'text')
        .map((b) => b.text)
        .join('')
        .trim()
    : '';
  if (!text) {
    throw new Error('Anthropic returned an empty response.');
  }
  return text;
}

const LANGUAGE_MODEL_IO = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }]
};

/**
 * Attempts Chrome's built-in LanguageModel API in the current JS context (service worker / window)
 * ONLY if the model is already ready (no user gesture needed to download).
 */
export async function tryBuiltinLanguageModel({ systemPrompt, userPrompt, globalObj = globalThis }) {
  const api = globalObj?.LanguageModel;
  if (!api || typeof api.availability !== 'function' || typeof api.create !== 'function') {
    throw new Error('Chrome Built-in AI (LanguageModel) is not supported in this browser.');
  }

  const status = await api.availability(LANGUAGE_MODEL_IO);
  if (status === 'unavailable' || status === 'no') {
    throw new Error('Chrome Built-in AI (Gemini Nano) is unavailable on this device.');
  }
  if (status === 'downloadable' || status === 'downloading') {
    throw new Error(
      `Chrome Built-in AI (Gemini Nano) is currently "${status}". Open the Huh? Duh! popup or click Huh?/Duh! on a page to download it.`
    );
  }

  const sampling = {};
  if (typeof api.params === 'function') {
    try {
      const params = await api.params();
      if (typeof params?.maxTemperature === 'number') {
        sampling.temperature = Math.min(0.4, params.maxTemperature);
      }
      if (typeof params?.defaultTopK === 'number' && typeof params?.maxTopK === 'number') {
        sampling.topK = Math.min(params.defaultTopK, params.maxTopK);
      }
    } catch {
      // use defaults
    }
  }

  const session = await api.create({
    ...LANGUAGE_MODEL_IO,
    ...sampling,
    initialPrompts: [{ role: 'system', content: systemPrompt }]
  });

  try {
    const raw = await session.prompt(userPrompt);
    const text = String(raw || '').trim();
    if (!text) throw new Error('Chrome Built-in AI returned an empty response.');
    return {
      text,
      providerId: PROVIDERS.CHROME_BUILTIN,
      providerLabel: 'Chrome Built-in AI (Free)',
      model: 'gemini-nano'
    };
  } finally {
    if (typeof session.destroy === 'function') {
      session.destroy();
    }
  }
}

async function callPublicFreeChain({
  fetchImpl,
  systemPrompt,
  userPrompt,
  endpoints = PUBLIC_FREE_ENDPOINTS,
  timeoutMs = 20000
}) {
  const errors = [];
  for (const ep of endpoints) {
    try {
      const text = await callOpenAICompatible({
        fetchImpl,
        url: ep.url,
        apiKey: ep.apiKey || '',
        model: ep.model,
        systemPrompt,
        userPrompt,
        timeoutMs
      });
      return {
        text,
        providerId: PROVIDERS.PUBLIC_FREE,
        providerLabel: `${ep.name} (Free)`,
        model: ep.model
      };
    } catch (err) {
      errors.push(`${ep.name}: ${err?.message || String(err)}`);
    }
  }

  throw new Error(
    `Public free LLM endpoints are temporarily unavailable or rate-limited (${errors.join(
      ' | '
    )}). Open Settings to add a free Google Gemini / OpenRouter / Groq key or use local Ollama.`
  );
}

/**
 * Unified rewrite router. Builds provider-budgeted context + prompts and dispatches
 * to the configured provider (or Smart Free Auto fallback chain).
 */
export async function generateRewrite({
  mode,
  selectedText,
  pageContext,
  settings,
  fetchImpl = globalThis.fetch,
  builtinRunner = tryBuiltinLanguageModel,
  skipBuiltin = false,
  publicEndpoints = PUBLIC_FREE_ENDPOINTS,
  timeoutMs = DEFAULT_TIMEOUT_MS
}) {
  const providerId = settings?.provider || PROVIDERS.FREE_AUTO;
  const includeFullPageContext = settings?.includeFullPageContext !== false;

  const buildForProvider = (targetProviderId) => {
    const budget = getContextBudgetForProvider(targetProviderId);
    const formattedContext = includeFullPageContext
      ? formatPageContext(pageContext, selectedText, budget)
      : '';
    return buildRewritePrompts({
      mode,
      selectedText,
      formattedContext,
      huhStyle: settings?.huhStyle || 'eli5',
      duhStyle: settings?.duhStyle || 'crisp'
    });
  };

  let result;

  if (providerId === PROVIDERS.FREE_AUTO) {
    let builtinError = null;
    if (!skipBuiltin) {
      try {
        const prompts = buildForProvider(PROVIDERS.CHROME_BUILTIN);
        result = await builtinRunner(prompts);
      } catch (err) {
        builtinError = err;
      }
    }

    if (!result) {
      try {
        const prompts = buildForProvider(PROVIDERS.PUBLIC_FREE);
        result = await callPublicFreeChain({
          fetchImpl,
          ...prompts,
          endpoints: publicEndpoints,
          timeoutMs: Math.min(timeoutMs, 22000)
        });
      } catch (publicErr) {
        const prefix = builtinError
          ? `Chrome Built-in AI skipped (${builtinError.message}). `
          : '';
        throw new Error(`${prefix}${publicErr.message}`);
      }
    }
  } else if (providerId === PROVIDERS.CHROME_BUILTIN) {
    const prompts = buildForProvider(PROVIDERS.CHROME_BUILTIN);
    result = await builtinRunner(prompts);
  } else if (providerId === PROVIDERS.PUBLIC_FREE) {
    const prompts = buildForProvider(PROVIDERS.PUBLIC_FREE);
    result = await callPublicFreeChain({
      fetchImpl,
      ...prompts,
      endpoints: publicEndpoints,
      timeoutMs: Math.min(timeoutMs, 22000)
    });
  } else if (providerId === PROVIDERS.GEMINI) {
    const model = settings?.models?.[PROVIDERS.GEMINI] || PROVIDER_META[PROVIDERS.GEMINI].defaultModel;
    const apiKey = settings?.apiKeys?.[PROVIDERS.GEMINI] || '';
    const prompts = buildForProvider(PROVIDERS.GEMINI);
    const text = await callGemini({ fetchImpl, apiKey, model, ...prompts, timeoutMs });
    result = { text, providerId, providerLabel: 'Google Gemini', model };
  } else if (providerId === PROVIDERS.OPENAI) {
    const model = settings?.models?.[PROVIDERS.OPENAI] || PROVIDER_META[PROVIDERS.OPENAI].defaultModel;
    const apiKey = settings?.apiKeys?.[PROVIDERS.OPENAI] || '';
    if (!apiKey) throw new Error('OpenAI API key is missing. Add it in Huh? Duh! Settings.');
    const prompts = buildForProvider(PROVIDERS.OPENAI);
    const text = await callOpenAICompatible({
      fetchImpl,
      url: 'https://api.openai.com/v1/chat/completions',
      apiKey,
      model,
      ...prompts,
      timeoutMs
    });
    result = { text, providerId, providerLabel: 'OpenAI', model };
  } else if (providerId === PROVIDERS.ANTHROPIC) {
    const model =
      settings?.models?.[PROVIDERS.ANTHROPIC] || PROVIDER_META[PROVIDERS.ANTHROPIC].defaultModel;
    const apiKey = settings?.apiKeys?.[PROVIDERS.ANTHROPIC] || '';
    const prompts = buildForProvider(PROVIDERS.ANTHROPIC);
    const text = await callAnthropic({ fetchImpl, apiKey, model, ...prompts, timeoutMs });
    result = { text, providerId, providerLabel: 'Anthropic Claude', model };
  } else if (providerId === PROVIDERS.OPENROUTER) {
    const model =
      settings?.models?.[PROVIDERS.OPENROUTER] || PROVIDER_META[PROVIDERS.OPENROUTER].defaultModel;
    const apiKey = settings?.apiKeys?.[PROVIDERS.OPENROUTER] || '';
    if (!apiKey) throw new Error('OpenRouter API key is missing. Add it in Huh? Duh! Settings.');
    const prompts = buildForProvider(PROVIDERS.OPENROUTER);
    const text = await callOpenAICompatible({
      fetchImpl,
      url: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey,
      model,
      ...prompts,
      extraHeaders: {
        'HTTP-Referer': 'https://github.com/huh-duh-extension',
        'X-Title': 'Huh? Duh! Chrome Extension'
      },
      timeoutMs
    });
    result = { text, providerId, providerLabel: 'OpenRouter', model };
  } else if (providerId === PROVIDERS.GROQ) {
    const model = settings?.models?.[PROVIDERS.GROQ] || PROVIDER_META[PROVIDERS.GROQ].defaultModel;
    const apiKey = settings?.apiKeys?.[PROVIDERS.GROQ] || '';
    if (!apiKey) throw new Error('Groq API key is missing. Add it in Huh? Duh! Settings.');
    const prompts = buildForProvider(PROVIDERS.GROQ);
    const text = await callOpenAICompatible({
      fetchImpl,
      url: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey,
      model,
      ...prompts,
      timeoutMs
    });
    result = { text, providerId, providerLabel: 'Groq', model };
  } else if (providerId === PROVIDERS.CUSTOM) {
    const url = (settings?.customEndpointUrl || '').trim();
    if (!url) {
      throw new Error('Custom endpoint URL is empty. Configure it in Huh? Duh! Settings.');
    }
    const model = settings?.models?.[PROVIDERS.CUSTOM] || PROVIDER_META[PROVIDERS.CUSTOM].defaultModel;
    const apiKey = settings?.apiKeys?.[PROVIDERS.CUSTOM] || '';
    const prompts = buildForProvider(PROVIDERS.CUSTOM);
    const text = await callOpenAICompatible({
      fetchImpl,
      url,
      apiKey,
      model,
      ...prompts,
      timeoutMs
    });
    result = { text, providerId, providerLabel: 'Custom Endpoint', model };
  } else {
    throw new Error(`Unknown provider: ${providerId}`);
  }

  return {
    ...result,
    text: sanitizeRewriteOutput(result.text)
  };
}

/**
 * Runs a tiny smoke test against the selected provider settings.
 */
export async function testProviderConnection(settings, options = {}) {
  const started = Date.now();
  const res = await generateRewrite({
    mode: 'duh',
    selectedText:
      'Photosynthesis is the biological process by which plants convert light energy into chemical energy.',
    pageContext: { title: 'Connection Test', pageText: '' },
    settings,
    ...options
  });
  return {
    ok: true,
    latencyMs: Date.now() - started,
    providerLabel: res.providerLabel,
    model: res.model,
    sample: res.text
  };
}
