import type { Component } from "vue";

export interface ChoiceOption<Value extends string> {
  value: Value;
  label: string;
  icon?: Component;
}

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
