import type { Component } from "vue";

import IconVariable from "~icons/lucide/variable";

export const RESOURCE_TABS = ["variables"] as const;

export type ResourceTab = (typeof RESOURCE_TABS)[number];

export interface ResourceTabInfo {
  icon: Component;
  preview?: Component;
}

export const resourceTabInfo: Record<ResourceTab, ResourceTabInfo> = {
  variables: { icon: IconVariable },
};

export function isResourceTab(tab: string): tab is ResourceTab {
  return (RESOURCE_TABS as readonly string[]).includes(tab);
}
