import { MODES, PROVIDERS, PROVIDER_META } from '../shared/constants.js';
import { getSettings, saveSettings } from '../shared/storage.js';

const selectionPreview = document.getElementById('selection-preview');
const btnHuh = document.getElementById('btn-huh');
const btnDuh = document.getElementById('btn-duh');
const replacementsCard = document.getElementById('replacements-card');
const replacementsCount = document.getElementById('replacements-count');
const btnRestoreAll = document.getElementById('btn-restore-all');
const providerName = document.getElementById('provider-name');
const providerModel = document.getElementById('provider-model');
const nanoBadge = document.getElementById('nano-badge');
const btnDownloadNano = document.getElementById('btn-download-nano');
const togglePill = document.getElementById('toggle-pill');
const toggleContext = document.getElementById('toggle-context');
const openOptionsBtn = document.getElementById('open-options');
const openOptionsIcon = document.getElementById('open-options-icon');

let activeTabId = null;

function openSettings() {
  chrome.runtime.openOptionsPage();
  window.close();
}

openOptionsBtn.addEventListener('click', openSettings);
openOptionsIcon.addEventListener('click', openSettings);

const LANGUAGE_MODEL_IO = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }]
};

async function checkLocalNanoStatus() {
  const api = globalThis.LanguageModel;
  if (!api || typeof api.availability !== 'function') {
    return 'unavailable';
  }
  try {
    const status = await api.availability(LANGUAGE_MODEL_IO);
    return status === 'no' ? 'unavailable' : status;
  } catch {
    return 'unavailable';
  }
}

function renderNanoStatus(status, providerId) {
  btnDownloadNano.hidden = true;
  if (status === 'available' || status === 'readily') {
    nanoBadge.textContent = 'Gemini Nano Ready';
    nanoBadge.className = 'status-pill ready';
  } else if (status === 'downloadable') {
    nanoBadge.textContent = 'Nano Downloadable';
    nanoBadge.className = 'status-pill warn';
    if (providerId === PROVIDERS.FREE_AUTO || providerId === PROVIDERS.CHROME_BUILTIN) {
      btnDownloadNano.hidden = false;
    }
  } else if (status === 'downloading') {
    nanoBadge.textContent = 'Nano Downloading…';
    nanoBadge.className = 'status-pill warn';
  } else if (providerId === PROVIDERS.FREE_AUTO || providerId === PROVIDERS.PUBLIC_FREE) {
    nanoBadge.textContent = 'Public Free Cloud';
    nanoBadge.className = 'status-pill neutral';
  } else {
    nanoBadge.textContent = 'Cloud / Custom';
    nanoBadge.className = 'status-pill neutral';
  }
}

async function init() {
  const settings = await getSettings();
  const meta = PROVIDER_META[settings.provider] || PROVIDER_META[PROVIDERS.FREE_AUTO];

  providerName.textContent = meta.label;
  const activeModel = settings.models?.[settings.provider] || meta.defaultModel;
  providerModel.textContent = meta.requiresKey
    ? `Model: ${activeModel}`
    : meta.badge;

  togglePill.checked = settings.showFloatingPill !== false;
  toggleContext.checked = settings.includeFullPageContext !== false;

  const nanoStatus = await checkLocalNanoStatus();
  renderNanoStatus(nanoStatus, settings.provider);

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTabId = tab?.id || null;

  if (!activeTabId) return;

  async function queryTabStatus() {
    try {
      return await chrome.tabs.sendMessage(activeTabId, { type: 'GET_PAGE_STATUS' });
    } catch {
      // Tab may have been open before extension install/reload — inject on the fly
      if (chrome.scripting) {
        await chrome.scripting.insertCSS({
          target: { tabId: activeTabId },
          files: ['src/content/content.css']
        });
        await chrome.scripting.executeScript({
          target: { tabId: activeTabId },
          files: [
            'src/content/context-extractor.js',
            'src/content/replacer.js',
            'src/content/builtin-ai.js',
            'src/content/content.js'
          ]
        });
        return await chrome.tabs.sendMessage(activeTabId, { type: 'GET_PAGE_STATUS' });
      }
      throw new Error('Content script unavailable');
    }
  }

  try {
    const res = await queryTabStatus();
    if (res?.ok) {
      if (res.hasSelection) {
        selectionPreview.textContent = `“${res.selectionPreview}${
          res.selectionPreview.length >= 90 ? '…' : ''
        }”`;
        selectionPreview.classList.remove('muted');
        btnHuh.disabled = false;
        btnDuh.disabled = false;
      }

      if (res.stats?.total > 0) {
        replacementsCard.hidden = false;
        const n = res.stats.total;
        replacementsCount.textContent = `${n} passage${n === 1 ? '' : 's'} rewritten on page`;
      }

      if (res.builtinAI?.status && nanoStatus === 'unavailable') {
        renderNanoStatus(res.builtinAI.status, settings.provider);
      }
    }
  } catch {
    selectionPreview.textContent =
      'Open any normal webpage and highlight text to use Huh? Duh!';
  }
}

btnHuh.addEventListener('click', async () => {
  if (!activeTabId) return;
  await chrome.tabs.sendMessage(activeTabId, {
    type: 'TRIGGER_REWRITE_FROM_BACKGROUND',
    mode: MODES.HUH
  });
  window.close();
});

btnDuh.addEventListener('click', async () => {
  if (!activeTabId) return;
  await chrome.tabs.sendMessage(activeTabId, {
    type: 'TRIGGER_REWRITE_FROM_BACKGROUND',
    mode: MODES.DUH
  });
  window.close();
});

btnRestoreAll.addEventListener('click', async () => {
  if (!activeTabId) return;
  await chrome.tabs.sendMessage(activeTabId, { type: 'RESTORE_ALL' });
  replacementsCard.hidden = true;
});

togglePill.addEventListener('change', () => {
  saveSettings({ showFloatingPill: togglePill.checked });
});

toggleContext.addEventListener('change', () => {
  saveSettings({ includeFullPageContext: toggleContext.checked });
});

btnDownloadNano.addEventListener('click', async () => {
  const api = globalThis.LanguageModel;
  if (!api || typeof api.create !== 'function') return;
  btnDownloadNano.disabled = true;
  btnDownloadNano.textContent = 'Starting Gemini Nano download…';
  try {
    const session = await api.create({
      ...LANGUAGE_MODEL_IO,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          const pct = e.total
            ? Math.round((e.loaded / e.total) * 100)
            : Math.round((e.loaded || 0) * 100);
          btnDownloadNano.textContent = `Downloading Gemini Nano (${pct}%)…`;
        });
      }
    });
    session?.destroy?.();
    renderNanoStatus('available', PROVIDERS.FREE_AUTO);
  } catch (err) {
    btnDownloadNano.disabled = false;
    btnDownloadNano.textContent = `Download failed: ${err?.message || 'Try again'}`;
  }
});

init();
