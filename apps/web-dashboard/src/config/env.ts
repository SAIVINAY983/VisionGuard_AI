export const ENV = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api',
  inferenceBaseUrl: import.meta.env.VITE_INFERENCE_BASE_URL || '/inference',
  wsUrl: import.meta.env.VITE_WS_URL || '',
  githubUrl: 'https://github.com/SAIVINAY983/VisionGuard_AI',
} as const;
