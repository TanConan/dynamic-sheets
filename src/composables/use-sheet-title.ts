import { useI18n } from "vue-i18n";

export function useSheetTitle() {
  const { t } = useI18n();
  return (name: string) => name || t("toolbar.untitled");
}
