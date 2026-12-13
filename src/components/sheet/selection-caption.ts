import type { Component } from "vue";

export interface SelectionCaption {
  icon: Component;
  label: string;
  name?: string;
  group?: string;
}
