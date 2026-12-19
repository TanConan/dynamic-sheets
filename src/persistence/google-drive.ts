const FILES = "https://www.googleapis.com/drive/v3/files";
const UPLOADS = "https://www.googleapis.com/upload/drive/v3/files";
const ABOUT = "https://www.googleapis.com/drive/v3/about";
const SHEET_MIME_TYPE = "application/json";
const RATE_LIMIT_REASONS = /rateLimitExceeded|userRateLimitExceeded|backendError/;

export type DriveErrorKind = "unauthorized" | "notFound" | "unreachable" | "failed";

export class DriveError extends Error {
  constructor(readonly kind: DriveErrorKind) {
    super(`Google Drive request failed: ${kind}`);
  }
}

export interface DriveFileInfo {
  name: string;
  revision: string | undefined;
}

export interface DriveFile extends DriveFileInfo {
  text: string;
}

interface DriveFileFields {
  id?: string;
  name?: string;
  headRevisionId?: string;
}

async function request(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  } catch {
    throw new DriveError("unreachable");
  }
  if (!response.ok) {
    throw new DriveError(await errorKind(response));
  }
  return response;
}

async function errorKind(response: Response): Promise<DriveErrorKind> {
  if (response.status === 401) {
    return "unauthorized";
  }
  if (response.status === 404) {
    return "notFound";
  }
  if (response.status === 429 || response.status >= 500) {
    return "unreachable";
  }
  if (response.status === 403) {
    const body = (await response.json().catch(() => undefined)) as { error?: { errors?: { reason?: string }[] } } | undefined;
    const reason = body?.error?.errors?.[0]?.reason ?? "";
    return RATE_LIMIT_REASONS.test(reason) ? "unreachable" : "notFound";
  }
  return "failed";
}

function fileUrl(base: string, id: string, query: Record<string, string>) {
  return `${base}/${encodeURIComponent(id)}?${new URLSearchParams({ ...query, supportsAllDrives: "true" }).toString()}`;
}

export async function driveFileInfo(token: string, id: string): Promise<DriveFileInfo> {
  const fields = (await (await request(token, fileUrl(FILES, id, { fields: "name,headRevisionId" }))).json()) as DriveFileFields;
  return { name: fields.name ?? "", revision: fields.headRevisionId };
}

export async function readDriveFile(token: string, id: string): Promise<DriveFile> {
  const info = await driveFileInfo(token, id);
  const text = await (await request(token, fileUrl(FILES, id, { alt: "media" }))).text();
  return { ...info, text };
}

export async function createDriveFile(token: string, name: string, folderId: string): Promise<{ id: string; revision: string | undefined }> {
  const response = await request(token, `${FILES}?${new URLSearchParams({ fields: "id,headRevisionId", supportsAllDrives: "true" }).toString()}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: SHEET_MIME_TYPE, parents: [folderId] }),
  });
  const fields = (await response.json()) as DriveFileFields;
  if (fields.id === undefined) {
    throw new DriveError("failed");
  }
  return { id: fields.id, revision: fields.headRevisionId };
}

export async function updateDriveFile(token: string, id: string, text: string): Promise<string | undefined> {
  const response = await request(token, fileUrl(UPLOADS, id, { uploadType: "media", fields: "headRevisionId" }), {
    method: "PATCH",
    headers: { "Content-Type": SHEET_MIME_TYPE },
    body: text,
  });
  return ((await response.json()) as DriveFileFields).headRevisionId;
}

export async function driveUserEmail(token: string): Promise<string | undefined> {
  const response = await request(token, `${ABOUT}?fields=user(emailAddress)`);
  return ((await response.json()) as { user?: { emailAddress?: string } }).user?.emailAddress;
}
