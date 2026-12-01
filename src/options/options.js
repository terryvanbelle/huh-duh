import { PROVIDERS, PROVIDER_META } from '../shared/constants.js';
import { getSettings, saveSettings } from '../shared/storage.js';

const FREE_LIST = [PROVIDERS.FREE_AUTO, PROVIDERS.CHROME_BUILTIN, PROVIDERS.PUBLIC_FREE];
const BYOK_LIST = [
  PROVIDERS.GEMINI,
  PROVIDERS.OPENAI,
  PROVIDERS.ANTHROPIC,
  PROVIDERS.OPENROUTER,
  PROVIDERS.GROQ,
  PROVIDERS.CUSTOM
];

const freeContainer = document.getElementById('free-providers');
const byokContainer = document.getElementById('byok-providers');
const configBox = document.getElementById('provider-config');
const configTitle = document.getElementById('config-title');
const configKeyLink = document.getElementById('config-key-link');
const endpointField = document.getElementById('endpoint-field');
const customEndpointInput = document.getElementById('custom-endpoint');
const apiKeyField = document.getElementById('apikey-field');
const apiKeyInput = document.getElementById('api-key');
const toggleKeyVis = document.getElementById('toggle-key-vis');
const modelField = document.getElementById('model-field');
const modelInput = document.getElementById('model-name');
const modelSuggestions = document.getElementById('model-suggestions');
const nanoStatusChip = document.getElementById('nano-status-chip');
const nanoDownloadBanner = document.getElementById('nano-download-banner');
const btnDownloadNano = document.getElementById('btn-download-nano');
const btnTest = document.getElementById('btn-test');
const testResult = document.getElementById('test-result');
const huhStyleSelect = document.getElementById('huh-style');
const duhStyleSelect = document.getElementById('duh-style');
const optFullContext = document.getElementById('opt-full-context');
const optFloatingPill = document.getElementById('opt-floating-pill');
const saveToast = document.getElementById('save-toast');

let settings = null;
let saveToastTimer = null;

function flashSaved() {
  clearTimeout(saveToastTimer);
  saveToast.classList.add('show');
  saveToastTimer = setTimeout(() => saveToast.classList.remove('show'), 1600);
}

async function persist(partial) {
  settings = await saveSettings(partial);
  flashSaved();
}

function renderProviderCards() {
  freeContainer.innerHTML = '';
  byokContainer.innerHTML = '';

  const buildCard = (id) => {
    const meta = PROVIDER_META[id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `provider-card${settings.provider === id ? ' selected' : ''}`;
    btn.dataset.providerId = id;
    btn.innerHTML = `
      <div class="provider-top">
        <span class="provider-title">${meta.label}</span>
        <span class="provider-badge">${meta.badge}</span>
      </div>
      <div class="provider-desc">${meta.description}</div>
    `;
    btn.addEventListener('click', async () => {
      await persist({ provider: id });
      renderProviderCards();
      renderProviderConfig();
    });
    return btn;
  };

  FREE_LIST.forEach((id) => freeContainer.appendChild(buildCard(id)));
  BYOK_LIST.forEach((id) => byokContainer.appendChild(buildCard(id)));
}

function renderProviderConfig() {
  const id = settings.provider;
  const meta = PROVIDER_META[id];
  const needsConfig = BYOK_LIST.includes(id);

  configBox.hidden = !needsConfig;
  if (!needsConfig) return;

  configTitle.textContent = `${meta.label} Configuration`;

  if (meta.keyUrl) {
    configKeyLink.href = meta.keyUrl;
    configKeyLink.hidden = false;
  } else {
    configKeyLink.hidden = true;
  }

  endpointField.hidden = id !== PROVIDERS.CUSTOM;
  customEndpointInput.value = settings.customEndpointUrl || '';

  apiKeyField.hidden = false;
  apiKeyInput.type = 'password';
  toggleKeyVis.textContent = 'Show';
  apiKeyInput.value = settings.apiKeys?.[id] || '';
  apiKeyInput.placeholder =
    id === PROVIDERS.CUSTOM
      ? 'Optional Bearer token (leave blank for local Ollama)'
      : `Paste your ${meta.label} API key`;

  modelField.hidden = false;
  modelInput.value = settings.models?.[id] || meta.defaultModel || '';

  modelSuggestions.innerHTML = '';
  if (Array.isArray(meta.suggestedModels)) {
    meta.suggestedModels.forEach((m) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'model-chip';
      chip.textContent = m;
      chip.addEventListener('click', async () => {
        modelInput.value = m;
        await persist({ models: { [id]: m } });
      });
      modelSuggestions.appendChild(chip);
    });
  }
}

const LANGUAGE_MODEL_IO = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }]
};

async function checkNano() {
  const api = globalThis.LanguageModel;
  if (!api || typeof api.availability !== 'function') {
    nanoStatusChip.textContent = 'Chrome Built-in AI: Not detected';
    nanoStatusChip.className = 'chip neutral';
    nanoDownloadBanner.hidden = true;
    return;
  }
  try {
    const raw = await api.availability(LANGUAGE_MODEL_IO);
    const status = raw === 'no' ? 'unavailable' : raw;
    if (status === 'available' || status === 'readily') {
      nanoStatusChip.textContent = 'Chrome Built-in AI: Ready (Gemini Nano)';
      nanoStatusChip.className = 'chip ready';
      nanoDownloadBanner.hidden = true;
    } else if (status === 'downloadable') {
      nanoStatusChip.textContent = 'Chrome Built-in AI: Downloadable';
      nanoStatusChip.className = 'chip warn';
      nanoDownloadBanner.hidden = false;
    } else if (status === 'downloading') {
      nanoStatusChip.textContent = 'Chrome Built-in AI: Downloading…';
      nanoStatusChip.className = 'chip warn';
      nanoDownloadBanner.hidden = true;
    } else {
      nanoStatusChip.textContent = 'Chrome Built-in AI: Unavailable on device';
      nanoStatusChip.className = 'chip neutral';
      nanoDownloadBanner.hidden = true;
    }
  } catch {
    nanoStatusChip.textContent = 'Chrome Built-in AI: Unavailable';
    nanoStatusChip.className = 'chip neutral';
    nanoDownloadBanner.hidden = true;
  }
}

// --- Event Listeners ---
toggleKeyVis.addEventListener('click', () => {
  const showing = apiKeyInput.type === 'text';
  apiKeyInput.type = showing ? 'password' : 'text';
  toggleKeyVis.textContent = showing ? 'Show' : 'Hide';
});

apiKeyInput.addEventListener('change', async () => {
  const id = settings.provider;
  await persist({ apiKeys: { [id]: apiKeyInput.value.trim() } });
});

modelInput.addEventListener('change', async () => {
  const id = settings.provider;
  const fallback = PROVIDER_META[id]?.defaultModel || '';
  await persist({ models: { [id]: modelInput.value.trim() || fallback } });
});

customEndpointInput.addEventListener('change', async () => {
  await persist({ customEndpointUrl: customEndpointInput.value.trim() });
});

huhStyleSelect.addEventListener('change', async () => {
  await persist({ huhStyle: huhStyleSelect.value });
});

duhStyleSelect.addEventListener('change', async () => {
  await persist({ duhStyle: duhStyleSelect.value });
});

optFullContext.addEventListener('change', async () => {
  await persist({ includeFullPageContext: optFullContext.checked });
});

optFloatingPill.addEventListener('change', async () => {
  await persist({ showFloatingPill: optFloatingPill.checked });
});

btnDownloadNano.addEventListener('click', async () => {
  const api = globalThis.LanguageModel;
  if (!api || typeof api.create !== 'function') return;
  btnDownloadNano.disabled = true;
  btnDownloadNano.textContent = 'Starting download…';
  try {
    const session = await api.create({
      ...LANGUAGE_MODEL_IO,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          const pct = e.total
            ? Math.round((e.loaded / e.total) * 100)
            : Math.round((e.loaded || 0) * 100);
          btnDownloadNano.textContent = `Downloading (${pct}%)…`;
        });
      }
    });
    session?.destroy?.();
    await checkNano();
  } catch (err) {
    btnDownloadNano.disabled = false;
    btnDownloadNano.textContent = 'Retry Download';
    testResult.textContent = `Gemini Nano download failed: ${err?.message || err}`;
    testResult.className = 'test-result err';
  }
});

btnTest.addEventListener('click', async () => {
  const id = settings.provider;
  const trimmedEndpoint = customEndpointInput.value.trim();

  // Request optional host permission FIRST (before any await) to preserve the user gesture
  let permPromise = null;
  if (id === PROVIDERS.CUSTOM && trimmedEndpoint && chrome.permissions?.request) {
    try {
      const origin = new URL(trimmedEndpoint).origin;
      if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
        permPromise = chrome.permissions.request({ origins: [`${origin}/*`] });
      }
    } catch {
      // invalid URL will be reported by the test runner below
    }
  }

  btnTest.disabled = true;
  testResult.textContent = 'Testing connection…';
  testResult.className = 'test-result muted';

  try {
    if (permPromise) {
      await permPromise;
    }

    // Flush any unblurred input values
    if (BYOK_LIST.includes(id)) {
      await persist({
        apiKeys: { [id]: apiKeyInput.value.trim() },
        models: { [id]: modelInput.value.trim() || PROVIDER_META[id].defaultModel },
        customEndpointUrl: trimmedEndpoint
      });
    }

    // Check local Chrome Built-in AI first for chrome-builtin or free-auto (matches content script behavior)
    if (
      settings.provider === PROVIDERS.CHROME_BUILTIN ||
      settings.provider === PROVIDERS.FREE_AUTO
    ) {
      const api = globalThis.LanguageModel;
      if (api && typeof api.availability === 'function' && typeof api.create === 'function') {
        const status = await api.availability(LANGUAGE_MODEL_IO);
        if (status === 'available' || status === 'readily') {
          const t0 = Date.now();
          const session = await api.create(LANGUAGE_MODEL_IO);
          try {
            const sample = await session.prompt(
              'Summarize in 5 words: Plants convert sunlight into energy.'
            );
            testResult.textContent = `Connected to Chrome Built-in AI (gemini-nano) in ${
              Date.now() - t0
            }ms — “${String(sample).trim()}”`;
            testResult.className = 'test-result ok';
            return;
          } finally {
            session.destroy?.();
          }
        }
      }
      if (settings.provider === PROVIDERS.CHROME_BUILTIN) {
        throw new Error(
          'Chrome Built-in AI (Gemini Nano) is not ready on this device. Switch to Smart Free Auto or download it above.'
        );
      }
    }

    const res = await chrome.runtime.sendMessage({
      type: 'TEST_CONNECTION',
      settings
    });
    if (res?.ok) {
      testResult.textContent = `Connected to ${res.providerLabel} (${res.model}) in ${res.latencyMs}ms — “${res.sample}”`;
      testResult.className = 'test-result ok';
    } else {
      testResult.textContent = res?.error || 'Connection test failed.';
      testResult.className = 'test-result err';
    }
  } catch (err) {
    testResult.textContent = err?.message || 'Connection test failed.';
    testResult.className = 'test-result err';
  } finally {
    btnTest.disabled = false;
  }
});

async function init() {
  settings = await getSettings();
  huhStyleSelect.value = settings.huhStyle || 'eli5';
  duhStyleSelect.value = settings.duhStyle || 'crisp';
  optFullContext.checked = settings.includeFullPageContext !== false;
  optFloatingPill.checked = settings.showFloatingPill !== false;
  renderProviderCards();
  renderProviderConfig();
  await checkNano();
}

init();
