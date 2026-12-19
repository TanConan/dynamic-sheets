export interface GoogleConfig {
  clientId: string;
  apiKey: string;
  appId: string;
}

export function googleConfig(): GoogleConfig | undefined {
  const { VITE_GOOGLE_CLIENT_ID: clientId, VITE_GOOGLE_API_KEY: apiKey, VITE_GOOGLE_APP_ID: appId } = import.meta.env;
  return clientId && apiKey && appId ? { clientId, apiKey, appId } : undefined;
}
