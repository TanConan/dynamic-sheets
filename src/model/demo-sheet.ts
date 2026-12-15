import { createElement, createOption, styleSource, type ElementOfType, type ElementType } from "@/model/elements";
import { createPage, createSheet, type Sheet } from "@/model/sheet";
import type { FontWeight, TextAlign } from "@/script/style";

type ElementSetup<Type extends ElementType> = { x: number; y: number; w: number; h: number } & Partial<Omit<ElementOfType<Type>, "type" | "id">>;

export function createDemoSheet(): Sheet {
  const sheet = createSheet("Order");
  sheet.name = "Order form";
  const firstPage = sheet.layout.pages[0] ?? createPage("Order");
  const secondPage = createPage("Summary");
  sheet.layout.pages = [firstPage, secondPage];

  const add = <Type extends ElementType>(page: typeof firstPage, type: Type, setup: ElementSetup<Type>): ElementOfType<Type> => {
    const element = { ...createElement(type, { x: setup.x, y: setup.y }), ...setup } as ElementOfType<Type>;
    page.elements.push(element);
    return element;
  };
  const style = (fontSize: number, fontWeight?: FontWeight, textAlign?: TextAlign) => styleSource({ fontSize, fontWeight, textAlign });

  add(firstPage, "text", { x: 2, y: 2, w: 38, h: 3, content: "Order form", style: style(20, "bold") });

  const quantity = add(firstPage, "number", {
    x: 14,
    y: 7,
    w: 4,
    h: 2,
    name: "quantity",
    min: "1",
    max: "20",
    step: "1",
    style: style(11, undefined, "center"),
  });
  add(firstPage, "label", { x: 2, y: 7, w: 11, h: 2, content: "Quantity", for: quantity.id, style: style(11) });

  const unitPrice = add(firstPage, "number", {
    x: 14,
    y: 10,
    w: 8,
    h: 2,
    name: "unit_price",
    min: "0",
    max: "500",
    step: "5",
    stepButtons: true,
    style: style(11, undefined, "center"),
  });
  add(firstPage, "label", { x: 2, y: 10, w: 11, h: 2, content: "Unit price (EUR)", for: unitPrice.id, style: style(11) });

  const member = add(firstPage, "checkbox", { x: 14, y: 13, w: 2, h: 2, name: "member", display: "circle" });
  add(firstPage, "label", { x: 2, y: 13, w: 11, h: 2, content: "Member (-10%)", for: member.id, style: style(11) });

  const shipping = add(firstPage, "choice", {
    x: 14,
    y: 16,
    w: 14,
    h: 2,
    name: "shipping",
    options: [createOption("standard", "Standard (${5} EUR)"), createOption("express", "Express (${15} EUR)")],
    style: style(11),
  });
  add(firstPage, "label", { x: 2, y: 16, w: 11, h: 2, content: "Shipping", for: shipping.id, style: style(11) });

  const payment = add(firstPage, "choice", {
    x: 14,
    y: 19,
    w: 18,
    h: 2,
    name: "payment",
    display: "segment",
    orientation: "horizontal",
    options: [createOption("invoice", "Invoice"), createOption("card", "Card"), createOption("cash", "Cash")],
    style: style(11),
  });
  add(firstPage, "label", { x: 2, y: 19, w: 11, h: 2, content: "Payment", for: payment.id, style: style(11) });

  const notes = add(firstPage, "textarea", { x: 2, y: 23, w: 38, h: 8, name: "notes", style: style(11) });
  add(firstPage, "label", { x: 2, y: 22, w: 20, h: 1, content: "Extras & notes", for: notes.id, style: style(9, "bold") });

  add(firstPage, "text", {
    x: 2,
    y: 33,
    w: 38,
    h: 9,
    content: [
      "Subtotal: ${quantity * unit_price} EUR",
      "Discount: ${member ? -quantity * unit_price * 0.1 : 0; sign, decimals: 2} EUR",
      'Shipping: ${free_shipping ? 0 : shipping == "express" ? 15 : 5} EUR',
      'Gift wrap: ${gift ? ribbon + " ribbon, " + gift_wrap + " EUR" : "none"}',
      "Greeting card: ${card_fee[card]} EUR",
      "Candles: ${candles} × 2 EUR",
      'Total: ${quantity * unit_price * (member ? 0.9 : 1) + (free_shipping ? 0 : shipping == "express" ? 15 : 5) + gift_wrap + card_fee[card] + candles * 2} EUR',
      'Paid by ${payment == "card" ? "card" : payment}.',
    ].join("\n"),
    style: style(11),
  });

  add(firstPage, "text", { x: 2, y: 44, w: 38, h: 2, content: "This line has a typo: ${quantiy * 2}", style: style(10) });

  add(secondPage, "text", { x: 2, y: 2, w: 38, h: 4, content: "Second page – ${quantity} item(s) ordered.", style: style(14, "bold") });

  sheet.values[quantity.id] = 2;
  sheet.values[unitPrice.id] = 25;
  sheet.values[notes.id] = [
    "Wrap as a gift: @{gift = true;} (@{gift_wrap = gift ? 3 : 0} EUR)",
    'Ribbon: @{ribbon = "red"; display: "radio", options: {red: "Red", gold: "Gold", silver: "Silver"}}',
    "Card prices: @{card_fee = {none: 0, small: 1, large: 2}}",
    'Greeting card: @{card = "none"; display: "segment", options: {none: "None", small: "Small", large: "Large (" + card_fee.large + " EUR)"}}',
    "Candles: @{candles = 2; min: 0, max: 10, buttons}",
    "Free shipping from 100 EUR: @{free_shipping = quantity * unit_price >= 100;}",
    "Deliver after 5 pm.",
  ].join("\n");

  return sheet;
}
