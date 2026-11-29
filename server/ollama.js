import './env.js';
import { Ollama } from 'ollama';

const DEFAULT_OLLAMA_HOST = 'https://ollama.com';
const DEFAULT_OLLAMA_MODEL = 'glm-5.3-flash';

export function getOllamaApiKey() {
  return (process.env.OLLAMA_API_KEY || '').trim();
}

export function getOllamaHost() {
  const configured = (process.env.OLLAMA_URL || '').trim();
  const isHttpUrl = /^https?:\/\//i.test(configured);
  if (!isHttpUrl || (getOllamaApiKey() && configured.includes('127.0.0.1:11434'))) {
    return DEFAULT_OLLAMA_HOST;
  }
  return configured;
}

export function getOllamaModel() {
  const configured = (process.env.OLLAMA_MODEL || '').trim();
  if (!configured || (getOllamaApiKey() && configured === 'llama3')) {
    return DEFAULT_OLLAMA_MODEL;
  }
  return configured;
}

export function isOllamaConfigured() {
  return Boolean(getOllamaApiKey());
}

export function createOllamaClient() {
  const apiKey = getOllamaApiKey();
  const host = getOllamaHost();
  const headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined;
  return new Ollama({ host, ...(headers ? { headers } : {}) });
}

export async function chatWithOllama(messages, options = {}) {
  const apiKey = getOllamaApiKey();
  if (!apiKey) {
    throw new Error('OLLAMA_API_KEY is not configured');
  }

  const client = createOllamaClient();
  const model = options.model || getOllamaModel();
  const response = await client.chat({
    model,
    messages,
    stream: false,
    ...(options.format ? { format: options.format } : {}),
  });

  return {
    model,
    content: response?.message?.content?.trim() || '',
    response,
  };
}
