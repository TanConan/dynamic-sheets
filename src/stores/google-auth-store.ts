import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { z } from "zod";

import { googleConfig } from "@/persistence/google-config";
import { driveUserEmail } from "@/persistence/google-drive";
import { requestGoogleToken, revokeGoogleToken, type GoogleToken } from "@/persistence/google-identity";
import { loadGoogleIdentity, loadGooglePicker } from "@/persistence/google-scripts";

export const TOKEN_EXPIRY_MARGIN = 60_000;

const tokenSchema = z.object({ accessToken: z.string(), expiresAt: z.number() });

export const useGoogleAuthStore = defineStore(
  "google-auth",
  () => {
    const config = googleConfig();
    const configured = config !== undefined;

    const token = ref<GoogleToken | null>(null);
    const email = ref<string | null>(null);
    const lastFolder = ref<string | null>(null);

    const connected = computed(() => email.value !== null);

    function validToken() {
      const current = token.value;
      return current !== null && current.expiresAt - TOKEN_EXPIRY_MARGIN > Date.now() ? current.accessToken : undefined;
    }

    async function accessToken(signIn: boolean) {
      const valid = validToken();
      if (valid !== undefined || !signIn || config === undefined) {
        return valid;
      }
      const next = await requestGoogleToken(config.clientId, email.value ?? undefined).catch(() => undefined);
      if (next === undefined) {
        return undefined;
      }
      token.value = next;
      void loadEmail(next.accessToken);
      return next.accessToken;
    }

    async function loadEmail(accessToken: string) {
      const found = await driveUserEmail(accessToken).catch(() => undefined);
      if (found !== undefined && token.value?.accessToken === accessToken) {
        email.value = found;
      }
    }

    function preload() {
      if (configured) {
        void loadGoogleIdentity().catch(() => undefined);
        void loadGooglePicker().catch(() => undefined);
      }
    }

    function signIn() {
      return accessToken(true);
    }

    function forgetToken() {
      token.value = null;
    }

    async function signOut() {
      const current = token.value;
      token.value = null;
      email.value = null;
      if (current !== null) {
        await revokeGoogleToken(current.accessToken).catch(() => undefined);
      }
    }

    function rememberFolder(folderId: string) {
      lastFolder.value = folderId;
    }

    function sanitize() {
      token.value = tokenSchema.nullable().catch(null).parse(token.value);
      email.value = z.string().nullable().catch(null).parse(email.value);
      lastFolder.value = z.string().nullable().catch(null).parse(lastFolder.value);
    }

    return {
      config,
      configured,
      token,
      email,
      lastFolder,
      connected,
      validToken,
      accessToken,
      preload,
      signIn,
      forgetToken,
      signOut,
      rememberFolder,
      sanitize,
    };
  },
  {
    persist: {
      pick: ["token", "email", "lastFolder"],
      afterHydrate: ({ store }) => store.sanitize(),
    },
  },
);
