import type { GoogleConfig } from "@/persistence/google-config";
import { loadGooglePicker } from "@/persistence/google-scripts";

const FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";
const SHEET_MIME_TYPES = "application/json";

export interface PickerOptions {
  token: string;
  config: GoogleConfig;
  title: string;
  locale: string;
}

export interface PickedDriveFile {
  id: string;
  name: string;
}

function showPicker(picker: GooglePickerApi, options: PickerOptions, views: readonly GooglePickerDocsView[]): Promise<PickedDriveFile | undefined> {
  return new Promise((resolve) => {
    let builder = new picker.PickerBuilder()
      .setOAuthToken(options.token)
      .setDeveloperKey(options.config.apiKey)
      .setAppId(options.config.appId)
      .setLocale(options.locale)
      .setTitle(options.title)
      .enableFeature(picker.Feature.SUPPORT_DRIVES);
    for (const view of views) {
      builder = builder.addView(view);
    }
    const shown = builder
      .setCallback((response) => {
        if (response.action === picker.Action.PICKED) {
          const [doc] = response.docs ?? [];
          resolve(doc === undefined ? undefined : { id: doc.id, name: doc.name });
          shown.dispose();
        } else if (response.action === picker.Action.CANCEL) {
          resolve(undefined);
          shown.dispose();
        }
      })
      .build();
    shown.setVisible(true);
  });
}

export async function pickDriveSheet(options: PickerOptions): Promise<PickedDriveFile | undefined> {
  const picker = await loadGooglePicker();
  const view = (drives: boolean) => new picker.DocsView(picker.ViewId.DOCS).setMimeTypes(SHEET_MIME_TYPES).setIncludeFolders(true).setEnableDrives(drives);
  return showPicker(picker, options, [view(false), view(true)]);
}

export async function pickDriveFolder(options: PickerOptions, startFolder: string | undefined): Promise<PickedDriveFile | undefined> {
  const picker = await loadGooglePicker();
  const view = (drives: boolean) =>
    new picker.DocsView(picker.ViewId.FOLDERS).setMimeTypes(FOLDER_MIME_TYPE).setIncludeFolders(true).setSelectFolderEnabled(true).setEnableDrives(drives);
  const own = view(false);
  if (startFolder !== undefined) {
    own.setParent(startFolder);
  }
  return showPicker(picker, options, [own, view(true)]);
}
