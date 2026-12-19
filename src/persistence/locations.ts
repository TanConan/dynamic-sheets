import { z } from "zod";

export const sheetLocationSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("browser"), id: z.string() }),
  z.object({ kind: z.literal("disk"), id: z.string() }),
  z.object({ kind: z.literal("drive"), id: z.string() }),
]);

export type SheetLocation = z.infer<typeof sheetLocationSchema>;
export type FileLocationKind = Exclude<SheetLocation["kind"], "browser">;

export function sameLocation(a: SheetLocation | null | undefined, b: SheetLocation | null | undefined) {
  return a !== null && a !== undefined && b !== null && b !== undefined && a.kind === b.kind && a.id === b.id;
}
