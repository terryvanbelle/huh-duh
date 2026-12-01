import { MODES, PROVIDERS, getContextBudgetForProvider } from '../shared/constants.js';
import { formatPageContext } from '../shared/context.js';
import { buildRewritePrompts, sanitizeRewriteOutput } from '../shared/prompts.js';
import { getSettings } from '../shared/storage.js';
import { generateRewrite, testProviderConnection } from './providers.js';

const MENU_IDS = {
  HUH: 'huh-duh-context-huh',
  DUH: 'huh-duh-context-duh'
};

const CONTENT_CSS_FILES = ['src/content/content.css'];
const CONTENT_JS_FILES = [
  'src/content/context-extractor.js',
  'src/content/replacer.js',
  'src/content/builtin-ai.js',
  'src/content/content.js'
];

async function injectContentScript(tabId) {
  if (!tabId || !chrome.scripting) return false;
  try {
    await chrome.scripting.insertCSS({
      target: { tabId },
      files: CONTENT_CSS_FILES
    });
    await chrome.scripting.executeScript({
      target: { tabId },
      files: CONTENT_JS_FILES
    });
    return true;
  } catch {
    return false;
  }
}

async function injectIntoExistingTabs() {
  if (!chrome.tabs?.query || !chrome.scripting) return;
  try {
    // Avoid reading tab.url (requires "tabs" permission); chrome.scripting enforces granted origins
    const tabs = await chrome.tabs.query({ discarded: false });
    await Promise.allSettled(
      tabs.filter((tab) => Boolean(tab.id)).map((tab) => injectContentScript(tab.id))
    );
  } catch {
    // ignore
  }
}

function registerContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_IDS.HUH,
      title: 'Huh? — Simplify with context',
      contexts: ['selection']
    });
    chrome.contextMenus.create({
      id: MENU_IDS.DUH,
      title: 'Duh! — Summarize concisely',
      contexts: ['selection']
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenus();
  injectIntoExistingTabs();
});

chrome.runtime.onStartup?.addListener(() => {
  registerContextMenus();
});

async function triggerRewriteOnTab(tabId, mode) {
  if (!tabId) return;
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'TRIGGER_REWRITE_FROM_BACKGROUND',
      mode
    });
  } catch {
    // Content script wasn't injected yet (e.g., tab was open before install/reload)
    const injected = await injectContentScript(tabId);
    if (injected) {
      try {
        await chrome.tabs.sendMessage(tabId, {
          type: 'TRIGGER_REWRITE_FROM_BACKGROUND',
          mode
        });
      } catch {
        // ignore if restricted tab
      }
    }
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;
  if (info.menuItemId === MENU_IDS.HUH) {
    triggerRewriteOnTab(tab.id, MODES.HUH);
  } else if (info.menuItemId === MENU_IDS.DUH) {
    triggerRewriteOnTab(tab.id, MODES.DUH);
  }
});

chrome.commands?.onCommand.addListener(async (command) => {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) return;
  if (command === 'rewrite-huh') {
    triggerRewriteOnTab(activeTab.id, MODES.HUH);
  } else if (command === 'rewrite-duh') {
    triggerRewriteOnTab(activeTab.id, MODES.DUH);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'GET_SETTINGS') {
    (async () => {
      try {
        const settings = await getSettings();
        sendResponse({ ok: true, settings });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Could not load settings.' });
      }
    })();
    return true;
  }

  if (message.type === 'BUILD_LOCAL_PROMPTS') {
    (async () => {
      try {
        const settings = await getSettings();
        const budget = getContextBudgetForProvider(PROVIDERS.CHROME_BUILTIN);
        const formattedContext =
          settings.includeFullPageContext !== false
            ? formatPageContext(message.pageContext, message.selectedText, budget)
            : '';
        const prompts = buildRewritePrompts({
          mode: message.mode,
          selectedText: message.selectedText,
          formattedContext,
          huhStyle: settings.huhStyle,
          duhStyle: settings.duhStyle
        });
        sendResponse({ ok: true, prompts, settings });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Could not build prompts.' });
      }
    })();
    return true;
  }

  if (message.type === 'SANITIZE_OUTPUT') {
    sendResponse({ ok: true, text: sanitizeRewriteOutput(message.rawText || '') });
    return false;
  }

  if (message.type === 'REWRITE_TEXT') {
    (async () => {
      try {
        const settings = await getSettings();
        const result = await generateRewrite({
          mode: message.mode,
          selectedText: message.selectedText,
          pageContext: message.pageContext,
          settings,
          skipBuiltin: Boolean(message.skipBuiltin)
        });
        sendResponse({ ok: true, ...result });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Rewrite failed.' });
      }
    })();
    return true;
  }

  if (message.type === 'TEST_CONNECTION') {
    (async () => {
      try {
        const settings = message.settings || (await getSettings());
        const result = await testProviderConnection(settings);
        sendResponse(result);
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Connection test failed.' });
      }
    })();
    return true;
  }

  if (message.type === 'OPEN_OPTIONS') {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
