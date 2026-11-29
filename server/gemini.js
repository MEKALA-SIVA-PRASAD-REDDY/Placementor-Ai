import './env.js';
import { GoogleGenAI } from '@google/genai';

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

export function getGeminiApiKey() {
  return (process.env.GEMINI_API_KEY || '').trim();
}

export function getGeminiModel() {
  return (process.env.GEMINI_MODEL || '').trim() || DEFAULT_GEMINI_MODEL;
}

export function isGeminiConfigured() {
  return Boolean(getGeminiApiKey());
}

export function createGeminiClient() {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateWithGemini({ systemInstruction, prompt, responseMimeType, responseSchema, model }) {
  const ai = createGeminiClient();
  const targetModel = model || getGeminiModel();
  const config = {};
  if (systemInstruction) config.systemInstruction = systemInstruction;
  if (responseMimeType) config.responseMimeType = responseMimeType;
  if (responseSchema) config.responseSchema = responseSchema;

  const response = await ai.models.generateContent({
    model: targetModel,
    contents: prompt,
    ...(Object.keys(config).length ? { config } : {}),
  });

  return {
    model: targetModel,
    text: (response.text ?? '').trim(),
    response,
  };
}
