export const STORAGE_KEY = 'huhDuhSettings';

export const MODES = {
  HUH: 'huh',
  DUH: 'duh'
};

export const PROVIDERS = {
  FREE_AUTO: 'free-auto',
  CHROME_BUILTIN: 'chrome-builtin',
  PUBLIC_FREE: 'public-free',
  GEMINI: 'gemini',
  OPENAI: 'openai',
  ANTHROPIC: 'anthropic',
  OPENROUTER: 'openrouter',
  GROQ: 'groq',
  CUSTOM: 'custom'
};

export const PROVIDER_META = {
  [PROVIDERS.FREE_AUTO]: {
    id: PROVIDERS.FREE_AUTO,
    label: 'Smart Free Auto (Recommended)',
    badge: 'Free · No Key',
    description: 'Uses Chrome Built-in AI (Gemini Nano) on-device when available, and automatically falls back to a public free LLM endpoint.',
    requiresKey: false,
    defaultModel: 'auto',
    contextBudgetChars: 6000
  },
  [PROVIDERS.CHROME_BUILTIN]: {
    id: PROVIDERS.CHROME_BUILTIN,
    label: 'Chrome Built-in AI (Gemini Nano)',
    badge: 'Free · Local',
    description: 'Runs privately on your device using Chrome’s built-in LanguageModel API. Zero API keys, zero network calls.',
    requiresKey: false,
    defaultModel: 'gemini-nano',
    contextBudgetChars: 5000
  },
  [PROVIDERS.PUBLIC_FREE]: {
    id: PROVIDERS.PUBLIC_FREE,
    label: 'Public Free Cloud LLM',
    badge: 'Free · No Key',
    description: 'Uses a keyless public OpenAI-compatible community endpoint (subject to public rate limits).',
    requiresKey: false,
    defaultModel: 'default',
    contextBudgetChars: 14000
  },
  [PROVIDERS.GEMINI]: {
    id: PROVIDERS.GEMINI,
    label: 'Google Gemini API',
    badge: 'Free Tier / Paid',
    description: 'High quality and huge context window. Free tier keys available at Google AI Studio without a credit card.',
    requiresKey: true,
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.5-flash-lite'],
    keyUrl: 'https://aistudio.google.com/apikey',
    contextBudgetChars: 32000
  },
  [PROVIDERS.OPENAI]: {
    id: PROVIDERS.OPENAI,
    label: 'OpenAI',
    badge: 'BYOK',
    description: 'Connect your OpenAI API key for GPT models.',
    requiresKey: true,
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-5-mini'],
    keyUrl: 'https://platform.openai.com/api-keys',
    contextBudgetChars: 28000
  },
  [PROVIDERS.ANTHROPIC]: {
    id: PROVIDERS.ANTHROPIC,
    label: 'Anthropic Claude',
    badge: 'BYOK',
    description: 'Connect your Anthropic API key for Claude models (excellent nuanced rewriting).',
    requiresKey: true,
    defaultModel: 'claude-sonnet-4-5',
    suggestedModels: ['claude-sonnet-4-5', 'claude-haiku-4-5'],
    keyUrl: 'https://console.anthropic.com/settings/keys',
    contextBudgetChars: 32000
  },
  [PROVIDERS.OPENROUTER]: {
    id: PROVIDERS.OPENROUTER,
    label: 'OpenRouter',
    badge: 'Free & Paid Models',
    description: 'Access hundreds of frontier and :free open-weight models through one key.',
    requiresKey: true,
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
    suggestedModels: [
      'meta-llama/llama-3.3-70b-instruct:free',
      'google/gemini-2.5-flash',
      'anthropic/claude-sonnet-4.5',
      'openai/gpt-4o-mini'
    ],
    keyUrl: 'https://openrouter.ai/keys',
    contextBudgetChars: 24000
  },
  [PROVIDERS.GROQ]: {
    id: PROVIDERS.GROQ,
    label: 'Groq Cloud',
    badge: 'Fast · Free Tier',
    description: 'Ultra-fast inference on open-weight Llama models with a generous free tier.',
    requiresKey: true,
    defaultModel: 'llama-3.3-70b-versatile',
    suggestedModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    keyUrl: 'https://console.groq.com/keys',
    contextBudgetChars: 20000
  },
  [PROVIDERS.CUSTOM]: {
    id: PROVIDERS.CUSTOM,
    label: 'Custom OpenAI-Compatible / Local Ollama',
    badge: 'Custom / Local',
    description: 'Point to local Ollama (http://localhost:11434/v1/chat/completions), LM Studio, vLLM, or any OpenAI-compatible server.',
    requiresKey: false,
    defaultModel: 'llama3.2',
    contextBudgetChars: 16000
  }
};

export const PUBLIC_FREE_ENDPOINTS = [
  {
    name: 'LLM7 Public',
    url: 'https://api.llm7.io/v1/chat/completions',
    model: 'default',
    apiKey: 'unused'
  },
  {
    name: 'Pollinations Public',
    url: 'https://text.pollinations.ai/openai',
    model: 'openai',
    apiKey: ''
  }
];

export const DEFAULT_SETTINGS = {
  provider: PROVIDERS.FREE_AUTO,
  apiKeys: {
    [PROVIDERS.GEMINI]: '',
    [PROVIDERS.OPENAI]: '',
    [PROVIDERS.ANTHROPIC]: '',
    [PROVIDERS.OPENROUTER]: '',
    [PROVIDERS.GROQ]: '',
    [PROVIDERS.CUSTOM]: ''
  },
  models: {
    [PROVIDERS.GEMINI]: PROVIDER_META[PROVIDERS.GEMINI].defaultModel,
    [PROVIDERS.OPENAI]: PROVIDER_META[PROVIDERS.OPENAI].defaultModel,
    [PROVIDERS.ANTHROPIC]: PROVIDER_META[PROVIDERS.ANTHROPIC].defaultModel,
    [PROVIDERS.OPENROUTER]: PROVIDER_META[PROVIDERS.OPENROUTER].defaultModel,
    [PROVIDERS.GROQ]: PROVIDER_META[PROVIDERS.GROQ].defaultModel,
    [PROVIDERS.CUSTOM]: PROVIDER_META[PROVIDERS.CUSTOM].defaultModel
  },
  customEndpointUrl: 'http://localhost:11434/v1/chat/completions',
  showFloatingPill: true,
  huhStyle: 'eli5', // 'eli5' | 'plain' | 'analogy'
  duhStyle: 'crisp', // 'crisp' | 'bullets' | 'headline'
  includeFullPageContext: true
};

export function getContextBudgetForProvider(providerId) {
  const meta = PROVIDER_META[providerId] || PROVIDER_META[PROVIDERS.FREE_AUTO];
  return meta.contextBudgetChars;
}
