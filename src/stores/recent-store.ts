import { defineStore } from "pinia";
import { ref } from "vue";
import { z } from "zod";

import { sheetLocationSchema, type SheetLocation } from "@/persistence/locations";

export const MAX_RECENT_FILES = 20;

const recentFileSchema = z.object({
  id: z.string(),
  name: z.string(),
  fileName: z.string(),
  usedAt: z.number(),
});

export type RecentFile = z.infer<typeof recentFileSchema>;

export const useRecentStore = defineStore(
  "recent",
  () => {
    const current = ref<SheetLocation | null>(null);
    const files = ref<RecentFile[]>([]);

    function setCurrent(location: SheetLocation | null) {
      current.value = location;
    }

    function findFile(id: string) {
      return files.value.find((file) => file.id === id);
    }

    function rememberFile(file: RecentFile) {
      files.value = [file, ...files.value.filter((candidate) => candidate.id !== file.id)].toSorted((a, b) => b.usedAt - a.usedAt).slice(0, MAX_RECENT_FILES);
    }

    function forgetFile(id: string) {
      files.value = files.value.filter((file) => file.id !== id);
    }

    function sanitize() {
      current.value = sheetLocationSchema.nullable().catch(null).parse(current.value);
      files.value = z.array(recentFileSchema).catch([]).parse(files.value);
    }

    return { current, files, setCurrent, findFile, rememberFile, forgetFile, sanitize };
  },
  {
    persist: {
      pick: ["current", "files"],
      afterHydrate: ({ store }) => store.sanitize(),
    },
  },
);
