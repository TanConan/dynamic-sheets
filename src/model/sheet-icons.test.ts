import { describe, expect, it } from "vitest";

import { iconFileProblem, iconKeyFromFileName, iconKeyProblem, iconMaskImage, iconSvg, MAX_ICON_BYTES } from "@/model/sheet-icons";

const ICONS = [{ key: "aura", file: "a".repeat(64) }];

describe("sheet icons", () => {
  it("accepts SVG documents, also with an XML declaration, comments and a doctype", () => {
    expect(iconFileProblem('<svg viewBox="0 0 1 1"></svg>')).toBeUndefined();
    expect(iconFileProblem('<?xml version="1.0" encoding="UTF-8"?>\n<!-- made by hand -->\n<!DOCTYPE svg>\n<SVG>\n</SVG>\n')).toBeUndefined();
    expect(iconFileProblem("<svgx></svgx>")).toBe("invalid");
    expect(iconFileProblem("<html><svg></svg></html>")).toBe("invalid");
    expect(iconFileProblem("just text")).toBe("invalid");
  });

  it("rejects files above the size limit", () => {
    expect(iconFileProblem(`<svg>${"x".repeat(MAX_ICON_BYTES - 11)}</svg>`)).toBeUndefined();
    expect(iconFileProblem(`<svg>${"x".repeat(MAX_ICON_BYTES - 10)}</svg>`)).toBe("tooLarge");
    expect(iconFileProblem(`<svg>${"ä".repeat(MAX_ICON_BYTES / 2)}</svg>`)).toBe("tooLarge");
  });

  it("drops a byte order mark and surrounding white space", () => {
    expect(iconSvg("﻿  <svg></svg>\n")).toBe("<svg></svg>");
  });

  it("makes a valid, free key from a file name", () => {
    expect(iconKeyFromFileName("Tower Shield.svg", [])).toBe("tower_shield");
    expect(iconKeyFromFileName("my-icon (1).SVG", [])).toBe("my_icon_1");
    expect(iconKeyFromFileName("2 swords.svg", [])).toBe("icon_2_swords");
    expect(iconKeyFromFileName("€.svg", [])).toBe("icon");
    expect(iconKeyFromFileName("aura.svg", ["aura", "aura_2"])).toBe("aura_3");
  });

  it("finds problems of a key, built-in keys included", () => {
    expect(iconKeyProblem(ICONS, "aura", "aura")).toBeUndefined();
    expect(iconKeyProblem(ICONS, "")).toBe("required");
    expect(iconKeyProblem(ICONS, "1st")).toBe("invalid");
    expect(iconKeyProblem(ICONS, "aura")).toBe("taken");
    expect(iconKeyProblem(ICONS, "heart")).toBe("builtIn");
    expect(iconKeyProblem(ICONS, "halo")).toBeUndefined();
  });

  it("turns an SVG into a CSS image, adding the SVG namespace an image needs", () => {
    const image = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    const namespaced = '<svg xmlns="http://www.w3.org/2000/svg" a="b"></svg>';
    expect(iconMaskImage(namespaced)).toBe(image(namespaced));
    expect(iconMaskImage('<svg a="b"></svg>')).toBe(image(namespaced));
    expect(iconMaskImage('<?xml version="1.0"?><svg><g/></svg>')).toBe(image('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><g/></svg>'));
  });
});
