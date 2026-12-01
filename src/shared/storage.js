import { DEFAULT_SETTINGS, STORAGE_KEY } from './constants.js';

function deepMergeSettings(stored) {
  if (!stored || typeof stored !== 'object') {
    return structuredClone(DEFAULT_SETTINGS);
  }
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    apiKeys: {
      ...DEFAULT_SETTINGS.apiKeys,
      ...(stored.apiKeys || {})
    },
    models: {
      ...DEFAULT_SETTINGS.models,
      ...(stored.models || {})
    }
  };
}

export async function getSettings() {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    return structuredClone(DEFAULT_SETTINGS);
  }
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return deepMergeSettings(result?.[STORAGE_KEY]);
}

export async function saveSettings(partialOrFull) {
  const current = await getSettings();
  const merged = deepMergeSettings({
    ...current,
    ...partialOrFull,
    apiKeys: {
      ...current.apiKeys,
      ...(partialOrFull.apiKeys || {})
    },
    models: {
      ...current.models,
      ...(partialOrFull.models || {})
    }
  });
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({ [STORAGE_KEY]: merged });
  }
  return merged;
}
