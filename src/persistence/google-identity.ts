import { loadGoogleIdentity } from "@/persistence/google-scripts";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

export interface GoogleToken {
  accessToken: string;
  expiresAt: number;
}

export async function requestGoogleToken(clientId: string, loginHint: string | undefined): Promise<GoogleToken | undefined> {
  const oauth2 = await loadGoogleIdentity();
  return new Promise((resolve) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      prompt: "",
      login_hint: loginHint,
      callback: (response) => {
        const granted = response.error === undefined && oauth2.hasGrantedAllScopes(response, DRIVE_SCOPE);
        resolve(granted ? { accessToken: response.access_token, expiresAt: Date.now() + Number(response.expires_in) * 1000 } : undefined);
      },
      error_callback: () => resolve(undefined),
    });
    client.requestAccessToken();
  });
}

export async function revokeGoogleToken(accessToken: string) {
  const oauth2 = await loadGoogleIdentity();
  await new Promise<void>((resolve) => oauth2.revoke(accessToken, resolve));
}
