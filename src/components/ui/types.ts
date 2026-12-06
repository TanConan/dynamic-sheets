import type { Component } from "vue";

export interface ChoiceOption<Value extends string> {
  value: Value;
  label: string;
  icon?: Component;
  disabled?: boolean;
  tone?: "danger";
}

export type Breakpoint = "xxs" | "xs" | "sm" | "md" | "lg" | "xl";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "inherit";

export type Tone = "neutral" | "primary" | "success" | "warning" | "danger";

export interface TreeItem {
  id: string;
  children?: readonly TreeItem[];
}
