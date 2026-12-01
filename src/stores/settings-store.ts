import { defineStore } from "pinia";
import { ref } from "vue";
import { z } from "zod";

export const useSettingsStore = defineStore(
  "settings",
  () => {
    const autosave = ref(true);

    function setAutosave(enabled: boolean) {
      autosave.value = enabled;
    }

    function sanitize() {
      autosave.value = z.boolean().catch(true).parse(autosave.value);
    }

    return { autosave, setAutosave, sanitize };
  },
  {
    persist: {
      pick: ["autosave"],
      afterHydrate: ({ store }) => store.sanitize(),
    },
  },
);
