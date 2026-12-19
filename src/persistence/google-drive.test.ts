import { afterEach, describe, expect, it, vi } from "vitest";

import { createDriveFile, DriveError, driveFileInfo, readDriveFile, updateDriveFile } from "@/persistence/google-drive";

function respond(status: number, body: unknown = {}) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
}

function stubFetch(...responses: (Response | Error)[]) {
  const fetchMock = vi.fn(async () => {
    const next = responses.shift();
    if (next instanceof Error) {
      throw next;
    }
    return next ?? respond(500);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function errorKindOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error instanceof DriveError ? error.kind : "other";
  }
  return "none";
}

describe("Google Drive client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads a file's name, content revision and text with the access token", async () => {
    const fetchMock = stubFetch(respond(200, { name: "Spells.sheet.json", headRevisionId: "r7" }), respond(200, "{}"));
    expect(await readDriveFile("token", "file id")).toEqual({ name: "Spells.sheet.json", revision: "r7", text: "{}" });
    const [infoUrl, infoInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(infoUrl).toContain("/files/file%20id?");
    expect(infoUrl).toContain("fields=name%2CheadRevisionId");
    expect(infoUrl).toContain("supportsAllDrives=true");
    expect(infoInit.headers).toEqual({ Authorization: "Bearer token" });
    expect((fetchMock.mock.calls[1] as unknown as [string])[0]).toContain("alt=media");
  });

  it("creates a sheet file in a folder and uploads its content", async () => {
    const fetchMock = stubFetch(respond(200, { id: "new", headRevisionId: "r1" }), respond(200, { headRevisionId: "r2" }));
    expect(await createDriveFile("token", "Hero.sheet.json", "folder")).toEqual({ id: "new", revision: "r1" });
    const [, createInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(createInit.method).toBe("POST");
    expect(JSON.parse(createInit.body as string)).toEqual({ name: "Hero.sheet.json", mimeType: "application/json", parents: ["folder"] });

    expect(await updateDriveFile("token", "new", "text")).toBe("r2");
    const [uploadUrl, uploadInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(uploadUrl).toContain("/upload/drive/v3/files/new?");
    expect(uploadUrl).toContain("uploadType=media");
    expect(uploadInit).toMatchObject({ method: "PATCH", body: "text" });
  });

  it("tells expired access, missing files and unreachable Drive apart", async () => {
    stubFetch(respond(401));
    expect(await errorKindOf(driveFileInfo("token", "id"))).toBe("unauthorized");
    stubFetch(respond(404));
    expect(await errorKindOf(driveFileInfo("token", "id"))).toBe("notFound");
    stubFetch(respond(403, { error: { errors: [{ reason: "appNotAuthorizedToFile" }] } }));
    expect(await errorKindOf(driveFileInfo("token", "id"))).toBe("notFound");
    stubFetch(respond(403, { error: { errors: [{ reason: "userRateLimitExceeded" }] } }));
    expect(await errorKindOf(driveFileInfo("token", "id"))).toBe("unreachable");
    stubFetch(respond(503));
    expect(await errorKindOf(driveFileInfo("token", "id"))).toBe("unreachable");
    stubFetch(new TypeError("Failed to fetch"));
    expect(await errorKindOf(driveFileInfo("token", "id"))).toBe("unreachable");
    stubFetch(respond(400));
    expect(await errorKindOf(driveFileInfo("token", "id"))).toBe("failed");
  });
});
