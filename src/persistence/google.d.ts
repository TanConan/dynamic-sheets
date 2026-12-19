export {};

declare global {
  interface GoogleTokenResponse {
    access_token: string;
    expires_in: number | string;
    scope: string;
    error?: string;
  }

  interface GoogleTokenClientConfig {
    client_id: string;
    scope: string;
    prompt?: string;
    login_hint?: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (error: { type: string }) => void;
  }

  interface GoogleTokenClient {
    requestAccessToken(): void;
  }

  interface GoogleOAuth2 {
    initTokenClient(config: GoogleTokenClientConfig): GoogleTokenClient;
    hasGrantedAllScopes(response: GoogleTokenResponse, ...scopes: string[]): boolean;
    revoke(accessToken: string, done?: () => void): void;
  }

  interface GooglePickerDocsView {
    setMimeTypes(mimeTypes: string): GooglePickerDocsView;
    setIncludeFolders(include: boolean): GooglePickerDocsView;
    setSelectFolderEnabled(enabled: boolean): GooglePickerDocsView;
    setEnableDrives(enabled: boolean): GooglePickerDocsView;
    setParent(folderId: string): GooglePickerDocsView;
  }

  interface GooglePickerResponse {
    action: string;
    docs?: readonly { id: string; name: string }[];
  }

  interface GooglePicker {
    setVisible(visible: boolean): void;
    dispose(): void;
  }

  interface GooglePickerBuilder {
    setOAuthToken(token: string): GooglePickerBuilder;
    setDeveloperKey(key: string): GooglePickerBuilder;
    setAppId(appId: string): GooglePickerBuilder;
    setLocale(locale: string): GooglePickerBuilder;
    setTitle(title: string): GooglePickerBuilder;
    addView(view: GooglePickerDocsView): GooglePickerBuilder;
    enableFeature(feature: string): GooglePickerBuilder;
    setCallback(callback: (response: GooglePickerResponse) => void): GooglePickerBuilder;
    build(): GooglePicker;
  }

  interface GooglePickerApi {
    PickerBuilder: new () => GooglePickerBuilder;
    DocsView: new (viewId: string) => GooglePickerDocsView;
    ViewId: { DOCS: string; FOLDERS: string };
    Feature: { SUPPORT_DRIVES: string };
    Action: { PICKED: string; CANCEL: string };
  }

  interface Window {
    google?: { accounts?: { oauth2: GoogleOAuth2 }; picker?: GooglePickerApi };
    gapi?: { load(library: string, options: { callback: () => void; onerror?: () => void }): void };
  }
}
