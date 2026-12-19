const IDENTITY_SCRIPT = "https://accounts.google.com/gsi/client";
const API_SCRIPT = "https://apis.google.com/js/api.js";

const loadedScripts = new Map<string, Promise<void>>();
let pickerLibrary: Promise<GooglePickerApi> | undefined;

function loadScript(src: string) {
  let loading = loadedScripts.get(src);
  if (loading === undefined) {
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.addEventListener("load", () => resolve());
      script.addEventListener("error", () => {
        loadedScripts.delete(src);
        script.remove();
        reject(new Error(`Could not load ${src}`));
      });
      document.head.append(script);
    });
    loadedScripts.set(src, loading);
  }
  return loading;
}

export async function loadGoogleIdentity(): Promise<GoogleOAuth2> {
  await loadScript(IDENTITY_SCRIPT);
  const oauth2 = window.google?.accounts?.oauth2;
  if (oauth2 === undefined) {
    throw new Error("Google Identity Services did not load");
  }
  return oauth2;
}

export function loadGooglePicker(): Promise<GooglePickerApi> {
  pickerLibrary ??= loadScript(API_SCRIPT).then(
    () =>
      new Promise<GooglePickerApi>((resolve, reject) => {
        window.gapi?.load("picker", {
          callback: () => (window.google?.picker === undefined ? reject(new Error("Google Picker did not load")) : resolve(window.google.picker)),
          onerror: () => reject(new Error("Google Picker did not load")),
        });
      }),
  );
  pickerLibrary.catch(() => (pickerLibrary = undefined));
  return pickerLibrary;
}
