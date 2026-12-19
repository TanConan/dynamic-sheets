import { createElement, createOption, isLabelable, type ElementOfType, type ElementType, type SheetElement, styleSource } from "@/model/elements";
import type { FontWeight, TextAlign } from "@/script/style";
import type { EmbeddedFiles } from "@/model/files";
import { createPage, createSheet, type Sheet, type SheetValue } from "@/model/sheet";
import { createGroup } from "@/model/sheet-groups";

const MARGIN = 2;
const CONTENT_WIDTH = 38;
const GAP = 2;
const CAPTION_ROWS = 2;

type Setup<Type extends ElementType> = { w: number; h: number } & Partial<Omit<ElementOfType<Type>, "type" | "id" | "x" | "y" | "w" | "h">>;

interface Canvas {
  add<Type extends ElementType>(type: Type, x: number, y: number, setup: Setup<Type>, value?: SheetValue): ElementOfType<Type>;
}

interface Example {
  caption: string;
  width: number;
  height: number;
  place: (canvas: Canvas, x: number, y: number) => SheetElement;
}

function style(fontSize: number, fontWeight?: FontWeight, textAlign?: TextAlign) {
  return styleSource({ fontSize, fontWeight, textAlign });
}

function code(source: string) {
  return source.replaceAll("${", "\\${").replaceAll("@{", "\\@{");
}

function show<Type extends ElementType>(
  caption: string,
  type: Type,
  setup: Setup<Type>,
  { width = setup.w, value }: { width?: number; value?: SheetValue } = {},
): Example {
  return { caption, width, height: setup.h, place: (canvas, x, y) => canvas.add(type, x, y, setup, value) };
}

function group(caption: string, width: number, height: number, place: Example["place"]): Example {
  return { caption, width, height, place };
}

function inline(caption: string, text: string, width = 18, height = 2): Example {
  return show(`${caption}\n${code(text)}`, "textarea", { w: width, h: height, style: style(10) }, { value: text });
}

function expression(caption: string, content: string, width = 11): Example {
  return show(`${caption}\n${code(content)}`, "text", { w: width, h: 2, content, style: style(10) });
}

function addPage(sheet: Sheet, name: string, showName = true) {
  const page = createPage(name);
  page.showName = showName;
  sheet.layout.pages.push(page);
  let y = MARGIN;

  const canvas: Canvas = {
    add(type, x, top, setup, value) {
      const element = { ...createElement(type, { x, y: top }), ...setup } as ElementOfType<typeof type>;
      page.elements.push(element);
      if (value !== undefined) {
        sheet.values[element.id] = value;
      }
      return element;
    },
  };
  const text = (content: string, rows: number, textStyle: string) => {
    canvas.add("text", MARGIN, y, { w: CONTENT_WIDTH, h: rows, content, style: textStyle });
    y += rows;
  };

  return {
    canvas,
    heading(content: string) {
      text(content, 2, style(16, "bold"));
      y += 1;
    },
    note(content: string, rows = 2) {
      text(content, rows, style(9));
      y += 1;
    },
    subheading(content: string) {
      text(content, 2, style(11, "bold"));
    },
    row(...examples: Example[]) {
      let x = MARGIN;
      for (const example of examples) {
        const target = example.place(canvas, x, y + CAPTION_ROWS);
        canvas.add("label", x, y, {
          w: example.width,
          h: CAPTION_ROWS,
          content: example.caption,
          for: isLabelable(target) ? target.id : null,
          style: style(7),
        });
        x += example.width + GAP;
      }
      y += CAPTION_ROWS + Math.max(...examples.map((example) => example.height)) + 1;
    },
  };
}

function sizeOptions() {
  return [createOption("s", "Small"), createOption("m", "Medium"), createOption("l", "Large")];
}

function addTextPage(sheet: Sheet) {
  const page = addPage(sheet, "Text & labels");
  page.heading("Showcase");
  page.note(
    "Every feature of Dynamic Sheets, arranged by element. Each example has a small caption above it. Design mode renders like fill mode and tints every calculated part; open an element to see its configuration.",
  );

  page.subheading("Text element");
  page.row(
    show("fontSize: 7", "text", { w: 8, h: 2, content: "Sample text", style: style(7) }),
    show("fontSize: 10 (default)", "text", { w: 8, h: 2, content: "Sample text", style: style(10) }),
    show("fontSize: 14", "text", { w: 8, h: 2, content: "Sample text", style: style(14) }),
    show("fontSize: 20", "text", { w: 8, h: 2, content: "Sample", style: style(20) }),
  );
  page.row(
    show("fontWeight: bold", "text", { w: 8, h: 2, content: "Sample text", style: style(10, "bold") }),
    show("textAlign: start", "text", { w: 8, h: 2, content: "Sample text", style: style(10, undefined, "start") }),
    show("textAlign: center", "text", { w: 8, h: 2, content: "Sample text", style: style(10, undefined, "center") }),
    show("textAlign: end", "text", { w: 8, h: 2, content: "Sample text", style: style(10, undefined, "end") }),
  );
  page.row(
    show("Number element strength", "number", { w: 4, h: 2, name: "strength", min: "1", max: "20" }, { width: 8, value: 14 }),
    show(`Expressions in ${code("${…}")} react to the inputs`, "text", {
      w: 18,
      h: 2,
      content: "Strength ${strength}, modifier ${floor((strength - 10) / 2); sign}",
      style: style(10),
    }),
    show("A boolean result: a disabled checkbox", "text", { w: 8, h: 2, content: "Strong: ${strength >= 14}", style: style(10) }),
  );
  page.row(
    show("A backslash keeps the braces as text", "text", { w: 12, h: 2, content: "\\${not calculated}, \\@{not declared}", style: style(10) }),
    show("Unknown variable: ? and an error badge", "text", { w: 12, h: 2, content: "Twice the level: ${levle * 2}", style: style(10) }),
    show("Too much text scrolls (design mode marks it)", "text", {
      w: 10,
      h: 2,
      content: "This text is longer than its box, so it scrolls inside the element. In design mode a warning in the corner shows the overflow.",
      style: style(10),
    }),
  );

  page.subheading("Label element");
  page.row(
    group("With a target: clicking the label focuses it", 10, 2, (canvas, x, y) => {
      const level = canvas.add("number", x + 6, y, { w: 4, h: 2, name: "level", min: "1", max: "20" }, 6);
      return canvas.add("label", x, y, { w: 6, h: 2, content: "Level", for: level.id, style: style(10) });
    }),
    show("Expressions in a label", "label", { w: 8, h: 2, content: "Level ${level} hero", style: style(10) }),
    show("A boolean in a label", "label", { w: 8, h: 2, content: "Veteran: ${level >= 5}", style: style(10) }),
    show("Without a target", "label", { w: 6, h: 2, content: "Just a label", style: style(10) }),
  );
}

function addNumberPage(sheet: Sheet) {
  const page = addPage(sheet, "Number");
  page.heading("Number");
  page.note("A dropdown with every value from min to max in steps. min, max and step are expressions, so a range can depend on other inputs.");

  page.subheading("Element");
  page.row(
    show("Defaults: 0 to 20, step 1", "number", { w: 3, h: 2, name: "num_default" }, { width: 8 }),
    show("stepButtons: −/+ beside the value", "number", { w: 6, h: 2, name: "num_buttons", stepButtons: true }, { width: 8, value: 5 }),
    show("max: 100, step: 5", "number", { w: 4, h: 2, name: "num_step", max: "100", step: "5" }, { width: 8, value: 25 }),
    show("max: 5, step: 0.5", "number", { w: 4, h: 2, name: "num_fraction", max: "5", step: "0.5" }, { width: 8, value: 2.5 }),
  );
  page.row(
    show("min: -10, max: 10", "number", { w: 4, h: 2, name: "num_negative", min: "-10", max: "10" }, { width: 8, value: -3 }),
    show("num_limit, used by the next two", "number", { w: 4, h: 2, name: "num_limit", min: "1", max: "50" }, { width: 8, value: 8 }),
    show("max: num_limit", "number", { w: 4, h: 2, name: "num_dynamic", min: "1", max: "num_limit" }, { width: 8, value: 4 }),
    show(`max: ${code("${num_limit * 2}")}`, "number", { w: 4, h: 2, name: "num_template", max: "${num_limit * 2}" }, { width: 8, value: 10 }),
  );
  page.row(
    show("textAlign: start", "number", { w: 6, h: 2, name: "num_start", style: style(10, undefined, "start") }, { width: 8, value: 7 }),
    show("textAlign: end", "number", { w: 6, h: 2, name: "num_end", style: style(10, undefined, "end") }, { width: 8, value: 7 }),
    show("fontSize: 14, bold", "number", { w: 6, h: 2, name: "num_bold", style: style(14, "bold", "center") }, { width: 8, value: 7 }),
    show("Too narrow: the buttons are hidden", "number", { w: 2, h: 2, name: "num_narrow", stepButtons: true }, { width: 8, value: 3 }),
  );
  page.row(
    show("More than 1000 values: a number field", "number", { w: 5, h: 2, name: "num_large", max: "5000" }, { width: 8, value: 1234 }),
    show("Error: max below min", "number", { w: 4, h: 2, name: "num_inverted", min: "10", max: "5" }, { width: 8, value: 10 }),
    show("Error: step not positive", "number", { w: 4, h: 2, name: "num_zero_step", step: "0" }, { width: 8, value: 2 }),
    show("Error: min is no number", "number", { w: 4, h: 2, name: "num_text_min", min: '"low"' }, { width: 8, value: 2 }),
  );

  page.subheading("Inline in a textarea");
  page.row(
    inline("Empty option list: all defaults, also without a name", "Arrows: @{num_arrows = 3;}, bolts: @{12;}"),
    inline("Range options", "Gold: @{num_gold = 30; min: 0, max: 100, step: 10}"),
  );
  page.row(
    inline("buttons adds −/+", "Torches: @{num_torches = 2; buttons}"),
    inline("Range from a variable", "Potions: @{num_potions = 1; min: 1, max: num_limit, buttons}"),
  );
  page.row(
    inline("More than 1000 values: a number field", "Silver: @{num_silver = 1234; max: 5000}"),
    inline("A number field with buttons", "Copper: @{num_copper = 250; max: 5000, buttons}"),
  );
  page.row(
    inline("Without options: plain values", "Rations: @{num_rations = 7}, doubled: @{num_doubled = num_rations * 2}"),
    inline("Error: max below min", "Rope: @{num_rope = 4; min: 5, max: 2}"),
  );
  page.row(
    inline("Error: unknown option", "Bolts: @{num_bolts = 1; size: 3}"),
    inline("Error: options need a fixed value", "Coins: @{num_coins = num_gold; min: 0}"),
  );
}

function addNumberFormatPage(sheet: Sheet) {
  const page = addPage(sheet, "Number formatting");
  page.heading("Number formatting");
  page.note(
    "Numbers render with at most 2 decimals. decimals, sign, grouping and unit change that for rendered values, inline number controls and number elements; the separators follow the app language.",
  );

  page.subheading("Rendered values");
  page.row(
    expression("Default: at most 2 decimals", "${3.14159} and ${2.5}"),
    expression("decimals: fixed digits", "${3.5; decimals: 2}, ${12.4; decimals: 0}"),
    expression("sign: always a sign", "${3; sign}, ${0; sign}, ${-2; sign}"),
  );
  page.row(
    expression("grouping: thousands separators", "${12500; grouping}"),
    expression("unit: text after the number", '${3.5; unit: "kg"}, ${12; unit: "%"}'),
    expression("unit: an icon", "${250; unit: #icon.coins}"),
  );
  page.row(
    expression("unit: rich text", '${3; unit: #icon.potion + " left"}'),
    expression("All together", "${1234.5; decimals: 2, sign, grouping, unit: #icon.gem}", 15),
    expression("A formatted tag", '${2; display: "tag", sign}', 7),
  );

  page.subheading("Number element");
  page.row(
    show("decimals: 2, step 0.25", "number", { w: 4, h: 2, name: "fmt_weight", max: "10", step: "0.25", decimals: "2" }, { width: 8, value: 2.5 }),
    show("sign, min: -5", "number", { w: 4, h: 2, name: "fmt_bonus", min: "-5", max: "5", sign: true, stepButtons: true }, { width: 8, value: 2 }),
    show(
      `unit: ${code("${#icon.coins}")}, grouping`,
      "number",
      { w: 6, h: 2, name: "fmt_gold", max: "50000", grouping: true, unit: "${#icon.coins}" },
      {
        width: 8,
        value: 12500,
      },
    ),
    show("unit: kg", "number", { w: 4, h: 2, name: "fmt_load", max: "40", unit: "kg" }, { width: 8, value: 12 }),
  );

  page.subheading("Inline in a textarea");
  page.row(
    inline("Formatting a dropdown", "Bonus: @{fmt_inline_bonus = 2; min: -5, max: 5, sign, buttons}"),
    inline("A number field shows the plain number while focused", "Gold: @{fmt_inline_gold = 12500; max: 50000, grouping, unit: #icon.coins}"),
  );

  page.subheading("Errors");
  page.row(
    expression("Error: decimals above 10", "${3.5; decimals: 11}"),
    expression("Error: an image as unit", "${3; unit: #image.portrait}"),
    expression("Error: sign on a string", '${"text"; display: "tag", sign}'),
  );
  page.row(
    show("Error: decimals is no number", "number", { w: 4, h: 2, name: "fmt_bad_decimals", decimals: '"two"' }, { width: 8, value: 3 }),
    inline("Error: decimals in a control", "Bolts: @{fmt_bolts = 3; decimals: -1}"),
  );
}

function addProgressPage(sheet: Sheet) {
  const page = addPage(sheet, "Progress bar");
  page.heading("Progress bar");
  page.note(
    `A number with display: "progress" is a bar instead of a dropdown. Drag it or tap a position; arrow keys step. The bar shows no number – write ${code("${…}")} next to it for that.`,
  );

  page.subheading("Element");
  page.row(
    show('display: "progress"', "number", { w: 8, h: 2, name: "bar_plain", display: "progress" }, { value: 12 }),
    show("stepButtons: −/+ beside the bar", "number", { w: 8, h: 2, name: "bar_buttons", display: "progress", stepButtons: true }, { value: 8 }),
    show("segments: 5 – a line every 5 values", "number", { w: 8, h: 2, name: "bar_segments", display: "progress", segments: "5" }, { value: 15 }),
    show("max: 5, segments: 1", "number", { w: 8, h: 2, name: "bar_steps", display: "progress", max: "5", segments: "1" }, { value: 3 }),
  );
  page.row(
    show("1 cell high: the size sets the thickness", "number", { w: 8, h: 1, name: "bar_thin", display: "progress" }, { value: 10 }),
    group(`max: bar_hp_max, the value with ${code("${…}")}`, 18, 2, (canvas, x, y) => {
      canvas.add("number", x, y, { w: 4, h: 2, name: "bar_hp_max", min: "1", max: "50" }, 30);
      const hp = canvas.add("number", x + 5, y, { w: 8, h: 2, name: "bar_hp", display: "progress", max: "bar_hp_max", stepButtons: true }, 21);
      canvas.add("text", x + 14, y, { w: 4, h: 2, content: "${bar_hp} / ${bar_hp_max}", style: style(10) });
      return hp;
    }),
    show("A value above max: a full bar", "number", { w: 8, h: 2, name: "bar_over", display: "progress", max: "10" }, { value: 14 }),
  );
  page.row(
    show("orientation: vertical", "number", { w: 2, h: 6, name: "bar_vertical", display: "progress", orientation: "vertical" }, { width: 8, value: 12 }),
    show(
      "vertical with stepButtons",
      "number",
      { w: 2, h: 8, name: "bar_vertical_buttons", display: "progress", orientation: "vertical", stepButtons: true },
      { width: 8, value: 6 },
    ),
    show(
      "vertical, segments: 4",
      "number",
      { w: 3, h: 6, name: "bar_vertical_segments", display: "progress", orientation: "vertical", segments: "4" },
      { width: 8, value: 9 },
    ),
    show("Error: segments below 0", "number", { w: 8, h: 2, name: "bar_negative", display: "progress", segments: "-1" }, { value: 5 }),
  );

  page.subheading("Inline in a textarea");
  page.row(
    inline('display: "progress"', 'HP: @{bar_in_hp = 14; display: "progress", max: 20}'),
    inline("width in em (default 6), an expression", 'Ammo: @{bar_in_ammo = 12; display: "progress", width: 10}'),
  );
  page.row(
    inline("buttons adds −/+", 'Rage: @{bar_in_rage = 3; display: "progress", max: 5, buttons}'),
    inline("segments: 1", 'Slots: @{bar_in_slots = 2; display: "progress", max: 4, segments: 1}'),
  );
  page.row(
    inline(`The value next to it with ${code("${…}")}`, 'Mana @{bar_in_mana = 7; display: "progress", max: 10} ${bar_in_mana} / 10'),
    inline("Without a name", 'Rage: @{2; display: "progress", max: 5, buttons}'),
  );
  page.row(
    inline("Error: width only with a progress bar", "Ki: @{bar_in_ki = 2; width: 5}"),
    inline("Error: width not above 0", 'Luck: @{bar_in_luck = 2; display: "progress", width: 0}'),
  );
  page.row(
    inline("Error: segments below 0", 'Rest: @{bar_in_rest = 1; display: "progress", segments: -2}'),
    inline("Error: max below min", 'Food: @{bar_in_food = 4; display: "progress", min: 5, max: 2}'),
  );
}

function addCheckboxPage(sheet: Sheet) {
  const page = addPage(sheet, "Checkbox");
  page.heading("Checkbox");
  page.note(
    'display chooses a square or a circle, each with or without a checkmark. With a checkmark (the default "square-checkmark") a checked box is filled and shows it, without one a smaller inner square or circle.',
  );

  page.subheading("Element");
  page.row(
    show('"square-checkmark" (default)', "checkbox", { w: 1, h: 1, name: "cb_square" }, { width: 8, value: true }),
    show('"square"', "checkbox", { w: 1, h: 1, name: "cb_square_plain", display: "square" }, { width: 8, value: true }),
    show('"circle-checkmark"', "checkbox", { w: 1, h: 1, name: "cb_circle", display: "circle-checkmark" }, { width: 8, value: true }),
    show('"circle"', "checkbox", { w: 1, h: 1, name: "cb_circle_plain", display: "circle" }, { width: 8, value: true }),
  );
  page.row(
    show("Unchecked square", "checkbox", { w: 1, h: 1, name: "cb_square_off" }, { width: 8 }),
    show("Unchecked circle", "checkbox", { w: 1, h: 1, name: "cb_circle_off", display: "circle-checkmark" }, { width: 8 }),
    show("2 × 2 cells: the box grows with the element", "checkbox", { w: 2, h: 2, name: "cb_large" }, { width: 8, value: true }),
    show("3 × 3 cells", "checkbox", { w: 3, h: 3, name: "cb_larger", display: "circle" }, { width: 8, value: true }),
  );

  page.subheading("Inline in a textarea");
  page.row(
    inline("A fixed boolean, with ;", "Torch lit: @{cb_torch = true;}"),
    inline('display: "circle"', 'Blessed: @{cb_blessed = true; display: "circle"}'),
  );
  page.row(
    inline('display: "square"', 'Poisoned: @{cb_poisoned = true; display: "square"}'),
    inline('display: "circle-checkmark"', 'Hidden: @{cb_hidden = true; display: "circle-checkmark"}'),
  );
  page.row(
    inline("Derived from an expression: disabled", "In the dark: @{cb_dark = !cb_torch;}"),
    inline("Error: invalid display", 'Cursed: @{cb_cursed = false; display: "dropdown"}'),
  );
  page.row(
    inline("Without ; a plain value: text", "Rested: @{cb_rested = true}, tired: @{cb_tired = !cb_rested}"),
    inline("Without a name", "Spell slots: @{true;} @{false;} @{false;}"),
  );
  page.row(
    inline('Without a name, display: "circle"', 'Inspired: @{true; display: "circle"}'),
    inline("Error: without a name, the ; is required", "Slot: @{true}"),
  );
  page.row(
    show(`A boolean in a text element: ${code("${cb_torch && cb_blessed}")}`, "text", {
      w: 18,
      h: 2,
      content: "Torch and blessing: ${cb_torch && cb_blessed}",
      style: style(10),
    }),
    show(`A boolean in a label: ${code("${cb_torch && !cb_blessed}")}`, "label", {
      w: 18,
      h: 2,
      content: "Torch only: ${cb_torch && !cb_blessed}",
      style: style(10),
    }),
  );
}

function addChoicePage(sheet: Sheet) {
  const page = addPage(sheet, "Choice");
  page.heading("Choice");
  page.note(
    "Chooses one of its options; its variable holds the key of the chosen option. display chooses a dropdown, radio buttons or a segmented control. The captions are labels: clicking one focuses the chosen option.",
  );

  page.subheading("Element");
  page.row(
    show('display: "dropdown" (default)', "choice", { w: 8, h: 2, name: "ch_dropdown", options: sizeOptions() }, { value: "m" }),
    show(
      'display: "segment" – equal segments fill the element',
      "choice",
      { w: 18, h: 2, name: "ch_segment", display: "segment", options: sizeOptions() },
      { value: "m" },
    ),
    show("Without options: disabled", "choice", { w: 8, h: 2, name: "ch_empty" }),
  );
  page.row(
    show('"radio", orientation: vertical', "choice", { w: 8, h: 4, name: "ch_radio_vertical", display: "radio", options: sizeOptions() }, { value: "m" }),
    show(
      '"radio", orientation: horizontal',
      "choice",
      { w: 18, h: 2, name: "ch_radio_horizontal", display: "radio", orientation: "horizontal", options: sizeOptions() },
      { value: "m" },
    ),
    show(
      "A full row wraps",
      "choice",
      { w: 8, h: 4, name: "ch_radio_wrapping", display: "radio", orientation: "horizontal", options: sizeOptions() },
      { value: "m" },
    ),
  );
  page.row(
    show(
      "A segment truncates labels that do not fit",
      "choice",
      { w: 8, h: 2, name: "ch_route", display: "segment", options: [createOption("north", "Northern route"), createOption("south", "Southern route")] },
      { value: "north" },
    ),
    group("Option labels with expressions (fee on the left)", 18, 2, (canvas, x, y) => {
      canvas.add("number", x, y, { w: 4, h: 2, name: "ch_fee", min: "5", max: "30", step: "5" }, 15);
      return canvas.add(
        "choice",
        x + 6,
        y,
        { w: 12, h: 2, name: "ch_shipping", options: [createOption("standard", "Standard (free)"), createOption("express", "Express (${ch_fee} EUR)")] },
        "express",
      );
    }),
    show("fontSize: 12, bold", "choice", { w: 8, h: 2, name: "ch_styled", options: sizeOptions(), style: style(12, "bold") }, { value: "l" }),
  );

  page.subheading("Inline in a textarea");
  page.row(
    inline("Dropdown (default)", 'Size: @{ch_size = "m"; options: {s: "Small", m: "Medium", l: "Large"}}'),
    inline('display: "segment"', 'Side: @{ch_side = "left"; display: "segment", options: {left: "Left", right: "Right"}}'),
  );
  page.row(inline('display: "radio"', 'Tea: @{ch_tea = "mint"; display: "radio", options: {green: "Green", black: "Black", mint: "Mint"}}', CONTENT_WIDTH));
  page.row(
    inline('Shorthand: {a} means {a: "a"}', 'Letter: @{ch_letter = "b"; options: {a, b, c}}'),
    inline("Options from a map variable", 'Cups: @{ch_cups = {s: "Small", l: "Large"}} @{ch_cup = "l"; options: ch_cups}'),
  );
  page.row(
    inline(
      "Labels from expressions",
      'Delivery: @{ch_delivery = "fast"; display: "segment", options: {std: "Standard", fast: "Express +" + ch_fee}}',
      CONTENT_WIDTH,
    ),
  );
  page.row(inline("Error: not one of the keys", 'Pick: @{ch_wrong = "z"; options: {a, b}}'), inline("Error: options missing", 'Pick: @{ch_missing = "a";}'));
  page.row(
    inline(
      'Without a name, also as "segment"',
      'Armor: @{"light"; options: {light, medium, heavy}} @{"main"; display: "segment", options: {main: "Main", off: "Off"}}',
    ),
    inline("Error: without a name, the ; is required", 'Armor: @{"light"}'),
  );
}

function addTextareaPage(sheet: Sheet) {
  const page = addPage(sheet, "Textarea & script");
  page.heading("Textarea & script");
  page.note(
    "A textarea is edited in fill mode by tapping it, with the cursor at the tapped place. While editing, expressions stay rendered; only the one the cursor touches shows its source (errors always do). Its text may declare variables and inline controls (see the other pages). With a name, its rendered text is a variable itself.",
  );

  page.subheading("Element");
  page.row(
    show(
      "Without a name: just notes",
      "textarea",
      { w: 18, h: 4, style: style(10) },
      { value: 'Tap to edit this text.\nIt keeps its line breaks.\nEmpty: ${""} (a placeholder while editing)' },
    ),
    show("With the name scr_motto", "textarea", { w: 18, h: 4, name: "scr_motto", style: style(10) }, { value: 'Fortune favors @{scr_hero = "Ayla"}.' }),
  );
  page.row(show("The rendered text of scr_motto", "text", { w: 38, h: 2, content: "Motto: ${scr_motto}", style: style(10) }));

  page.subheading("Expressions");
  page.row(
    inline("Declarations of every type", "Gold @{gold = 120}, rich @{rich = gold > 100}, prices @{prices = {sword: 15, shield: {small: 8, large: 20}}}", 38),
  );
  page.row(inline("Error: without a name, only a fixed value", "Gold: @{gold}"), inline("Error: a calculation needs a name", "More: @{gold + 1}"));
  page.row(
    expression("Arithmetic and parentheses", "${7 + 3 * 2} and ${(7 + 3) * 2}"),
    expression("Division and modulo", "${10 / 4} and ${17 % 5}"),
    expression("+ joins strings", '${scr_hero + " has " + gold + " gold"}'),
  );
  page.row(
    expression("Comparison and logic", "${gold >= 100 && !(gold > 500)}"),
    expression("Condition", '${rich ? "rich" : "poor"}'),
    expression("Rounding", "${floor(2.7)}, ${ceil(2.2)}, ${round(2.5)}"),
  );
  page.row(
    expression("abs, min and max", "${abs(-4)}, ${min(3, 1)}, ${max(3, 1)}"),
    expression("sign for modifiers", "${3; sign}, ${0; sign}, ${-1; sign}"),
    expression("Map access", "${prices.sword} and ${prices.shield.large}"),
  );
  page.row(
    expression("Access with an expression key", '${prices.shield[rich ? "large" : "small"]}'),
    expression("A map renders as its literal", "${prices.shield}"),
    expression("Maps compare by their entries", "${{a: 1, b: 2} == {b: 2, a: 1}}"),
  );
}

function colorOptions() {
  return [createOption("r", "${#color.red} Red"), createOption("g", "${#color.green} Green"), createOption("b", "${#color.blue} Blue")];
}

function addStylePage(sheet: Sheet) {
  const page = addPage(sheet, "Style & colors");
  page.heading("Style & colors");
  page.note(
    "The colors of the Colors tab are values: #color.key. A style map sets color, background, fontSize, fontWeight, fontStyle and (elements only) textAlign – for an element in its Style field, for a rendered value with the style option. color is always the foreground, background always the fill: behind text it is a marker.",
    3,
  );

  page.subheading("Element style");
  page.row(
    show("style: {color: #color.red}", "text", { w: 8, h: 2, content: "Red text", style: "{color: #color.red}" }),
    show("A theme color, bold", "text", { w: 8, h: 2, content: "Accent", style: '{color: #color.accent, fontWeight: "bold"}' }),
    show("Italic", "text", { w: 8, h: 2, content: "Whispered", style: '{fontStyle: "italic"}' }),
    show("background: a marker", "text", { w: 8, h: 2, content: "Marked text", style: "{background: #color.yellow}" }),
  );
  page.row(
    show("color: text and −/+", "number", { w: 4, h: 2, name: "sty_number", stepButtons: true, style: "{color: #color.green}" }, { width: 8, value: 7 }),
    show("background: a marker", "number", { w: 4, h: 2, name: "sty_marked_number", style: "{background: #color.yellow}" }, { width: 8, value: 4 }),
    show("background: the filled part", "number", { w: 8, h: 2, name: "sty_bar", display: "progress", style: "{background: #color.orange}" }, { value: 12 }),
    show("A light fill", "number", { w: 8, h: 2, name: "sty_light_bar", display: "progress", style: "{background: #color.yellow}" }, { value: 5 }),
  );
  page.row(
    show("background: the checked fill", "checkbox", { w: 1, h: 1, name: "sty_check", style: "{background: #color.teal}" }, { width: 8, value: true }),
    show("Contrast on a light fill", "checkbox", { w: 1, h: 1, name: "sty_light_check", style: "{background: #color.yellow}" }, { width: 8, value: true }),
    show("color: the checkmark", "checkbox", { w: 1, h: 1, name: "sty_mark_check", style: "{color: #color.red}" }, { width: 8, value: true }),
    show(
      "A circle: background is the dot",
      "checkbox",
      { w: 1, h: 1, name: "sty_dot_check", display: "circle", style: "{background: #color.red}" },
      { width: 8, value: true },
    ),
  );
  page.row(
    show(
      "background: the segment",
      "choice",
      { w: 8, h: 2, name: "sty_segment", display: "segment", options: sizeOptions(), style: "{background: #color.purple}" },
      { value: "m" },
    ),
    show(
      "background: the dot, color: labels",
      "choice",
      {
        w: 12,
        h: 2,
        name: "sty_radio",
        display: "radio",
        orientation: "horizontal",
        options: sizeOptions(),
        style: "{background: #color.pink, color: #color.ink}",
      },
      { value: "l" },
    ),
    show("color: the label", "choice", { w: 6, h: 2, name: "sty_dropdown", options: sizeOptions(), style: "{color: #color.blue}" }, { value: "s" }),
    show(
      "background: a marker",
      "choice",
      { w: 6, h: 2, name: "sty_marked_dropdown", options: sizeOptions(), style: "{background: #color.yellow}" },
      { width: 6, value: "s" },
    ),
  );
  page.row(
    show("sty_hp, used below", "number", { w: 4, h: 2, name: "sty_hp", max: "10", stepButtons: true }, { width: 8, value: 3 }),
    show("A style from an expression", "text", { w: 12, h: 2, content: "HP ${sty_hp}", style: "sty_hp < 5 ? {color: #color.red} : {}" }),
    show(
      "Inline controls take the element's style",
      "textarea",
      { w: 14, h: 2, style: "{background: #color.green}" },
      { value: "Rested @{sty_rested = true;}, food @{sty_food = 3; buttons}" },
    ),
  );

  page.subheading("Rendered values");
  page.row(
    inline("A color renders as a swatch", "Red ${#color.red}, primary ${#color.primary}"),
    inline("style of a value", '${"Warning"; style: {color: #color.red, fontWeight: "bold"}}'),
  );
  page.row(
    inline("fontSize: the line grows", 'Normal ${"big"; style: {fontSize: 16}} text'),
    inline("A reusable style", '@{sty_danger = {color: #color.red}}${"Danger"; style: sty_danger}'),
  );
  page.row(
    inline(
      "A boolean with each display",
      '${sty_hp < 5; display: "square-checkmark"} ${sty_hp < 5; display: "square"} ${sty_hp < 5; display: "circle-checkmark"} ${sty_hp < 5; display: "circle"}',
    ),
    inline("A number as a read-only bar", '${sty_hp; display: "progress", max: 10}'),
  );
  page.row(
    inline("style of a declaration", "Twice: @{sty_twice = sty_hp * 2; style: {color: #color.blue}}"),
    inline("A swatch keeps its own color", "${#color.red; style: {color: #color.blue}}"),
  );
}

const SHOWCASE_STYLES: Sheet["resources"]["styles"] = [
  { key: "sc_framed", style: "{borderWidth: 1, borderColor: #color.blue, borderRadius: 4, padding: 3}" },
  { key: "sc_heading", style: '{fontSize: 14, fontWeight: "bold", color: #color.blue}' },
  { key: "sc_card", style: '#style.sc_framed + {boxBackground: #color.yellow, borderStyle: "dashed"}' },
  { key: "sc_alert", style: "sc_box_hp < 5 ? {color: #color.red, borderWidth: 1.5, borderColor: #color.red} : {}" },
  { key: "sc_broken", style: "{borderWidth: -1}" },
  { key: "sc_loop", style: "#style.sc_loop + {padding: 1}" },
];

function addBoxStylePage(sheet: Sheet) {
  const page = addPage(sheet, "Box style");
  page.heading("Box style");
  page.note(
    "Every element has a box: borderWidth, borderStyle, borderColor, borderRadius (pt), boxBackground and padding (pt). The border is drawn over the edge of the box, only padding moves the content. Textareas and dropdowns start with a thin frame. Properties an element cannot use are ignored.",
    3,
  );

  page.subheading("Borders");
  page.row(
    show("borderWidth: 1", "text", { w: 8, h: 2, content: "Solid", style: "{borderWidth: 1}" }),
    show("dashed", "text", { w: 8, h: 2, content: "Dashed", style: '{borderWidth: 1, borderStyle: "dashed"}' }),
    show("dotted", "text", { w: 8, h: 2, content: "Dotted", style: '{borderWidth: 1.5, borderStyle: "dotted"}' }),
    show("double", "text", { w: 8, h: 2, content: "Double", style: '{borderWidth: 3, borderStyle: "double"}' }),
  );
  page.row(
    show("borderColor and radius", "text", { w: 8, h: 2, content: "Rounded", style: "{borderWidth: 1, borderColor: #color.red, borderRadius: 6}" }),
    show("boxBackground fills the box", "text", { w: 8, h: 2, content: "Filled", style: "{boxBackground: #color.yellow, borderRadius: 3}" }),
    show("padding moves the content", "text", { w: 8, h: 3, content: "Padded text", style: "{borderWidth: 0.5, padding: 6}" }),
    show("background stays a marker", "text", { w: 8, h: 2, content: "Marker", style: "{background: #color.yellow, borderWidth: 0.5}" }),
  );
  page.row(
    show("The default frame", "textarea", { w: 8, h: 2 }, { value: "Notes" }),
    show("No frame: borderWidth: 0", "textarea", { w: 8, h: 2, style: "{borderWidth: 0}" }, { value: "Notes" }),
    show(
      "A dropdown with a thick frame",
      "number",
      { w: 4, h: 2, name: "sc_box_number", style: "{borderWidth: 1.5, borderRadius: 8}" },
      { width: 8, value: 3 },
    ),
    show("An image with a rounded border", "image", { w: 4, h: 4, source: "#image.img_crest", style: "{borderWidth: 1, borderRadius: 8}" }, { width: 8 }),
  );
  page.row(
    show(
      "A choice with a box background",
      "choice",
      { w: 8, h: 2, name: "sc_box_choice", options: sizeOptions(), style: "{boxBackground: #color.paper, borderColor: #color.green}" },
      { value: "m" },
    ),
    show(
      "Radio buttons in a frame",
      "choice",
      { w: 8, h: 3, name: "sc_box_radio", display: "radio", orientation: "horizontal", options: sizeOptions(), style: "{borderWidth: 0.5, padding: 2}" },
      { value: "l" },
    ),
    show(
      "A framed checkbox",
      "checkbox",
      { w: 2, h: 2, name: "sc_box_check", style: "{borderWidth: 0.5, borderRadius: 2, padding: 2}" },
      { width: 8, value: true },
    ),
  );
}

function addNamedStylePage(sheet: Sheet) {
  sheet.resources.styles.push(...SHOWCASE_STYLES.map((namedStyle) => ({ ...namedStyle })));
  const page = addPage(sheet, "Named styles");
  page.heading("Named styles");
  page.note(
    "The Styles tab holds reusable styles: #style.key is their map. + merges maps (the right side wins), so an element adds to a named style with #style.key + {…}. A named style may read variables, colors and other styles. The context menu of a selection sets a named style for all selected elements.",
    3,
  );
  page.row(
    show("#style.sc_framed", "text", { w: 8, h: 3, content: "Framed", style: "#style.sc_framed" }),
    show("#style.sc_heading", "text", { w: 8, h: 2, content: "Heading", style: "#style.sc_heading" }),
    show("Built on another style", "text", { w: 8, h: 3, content: "Card", style: "#style.sc_card" }),
    show("Named style + changes", "text", { w: 8, h: 3, content: "Green card", style: "#style.sc_card + {boxBackground: #color.green, color: #color.paper}" }),
  );
  page.row(
    show("sc_box_hp, used below", "number", { w: 4, h: 2, name: "sc_box_hp", max: "10", stepButtons: true }, { width: 8, value: 3 }),
    show("A style that reads a variable", "text", { w: 12, h: 2, content: "HP ${sc_box_hp}", style: "#style.sc_alert" }),
    show("A named style on an image", "image", { w: 3, h: 3, source: "#image.img_crest", style: "#style.sc_framed" }, { width: 8 }),
  );

  page.subheading("Errors");
  page.row(
    show("Unknown named style", "text", { w: 8, h: 2, content: "Styled", style: "#style.sc_missing" }),
    show("A named style with errors", "text", { w: 8, h: 2, content: "Styled", style: "#style.sc_broken" }),
    show("A style in a cycle", "text", { w: 8, h: 2, content: "Styled", style: "#style.sc_loop" }),
    show("A negative length", "text", { w: 8, h: 2, content: "Styled", style: "{padding: -2}" }),
  );
  page.row(
    show("An unknown border style", "text", { w: 8, h: 2, content: "Styled", style: '{borderWidth: 1, borderStyle: "wavy"}' }),
    expression("A span ignores box properties", '${"x"; style: {borderWidth: 1}}', 18),
  );
}

function addShapePage(sheet: Sheet) {
  const page = addPage(sheet, "Shapes");
  page.heading("Shapes");
  page.note(
    "Shapes are static drawings: a rectangle, an ellipse or a line through points (half cells). Their style sets the stroke (border properties) and the fill (boxBackground). In design mode they are picked on their drawn parts only; a selected line shows its points.",
    3,
  );

  page.row(
    show("Rectangle", "shape", { w: 8, h: 4 }),
    show("Rounded and filled", "shape", { w: 8, h: 4, style: "{borderRadius: 8, boxBackground: #color.yellow, borderColor: #color.orange}" }),
    show("Ellipse", "shape", { w: 4, h: 4, display: "ellipse" }, { width: 8 }),
    show("A filled ellipse, no stroke", "shape", { w: 8, h: 4, display: "ellipse", style: "{borderWidth: 0, boxBackground: #color.teal}" }),
  );
  page.row(
    show("Line", "shape", {
      w: 8,
      h: 1,
      display: "line",
      points: [
        [0, 1],
        [16, 1],
      ],
    }),
    show("dashed, thicker", "shape", {
      w: 8,
      h: 1,
      display: "line",
      points: [
        [0, 1],
        [16, 1],
      ],
      style: '{borderWidth: 1.5, borderStyle: "dashed"}',
    }),
    show("dotted", "shape", {
      w: 8,
      h: 1,
      display: "line",
      points: [
        [0, 1],
        [16, 1],
      ],
      style: '{borderWidth: 2, borderStyle: "dotted"}',
    }),
    show("double", "shape", {
      w: 8,
      h: 1,
      display: "line",
      points: [
        [0, 1],
        [16, 1],
      ],
      style: '{borderWidth: 3, borderStyle: "double"}',
    }),
  );
  page.row(
    show("Arrowheads", "shape", {
      w: 8,
      h: 1,
      display: "line",
      points: [
        [0, 1],
        [16, 1],
      ],
      style: "{arrowEnd: true}",
    }),
    show("Both ends", "shape", {
      w: 8,
      h: 1,
      display: "line",
      points: [
        [0, 1],
        [16, 1],
      ],
      style: "{arrowStart: true, arrowEnd: true, borderWidth: 1}",
    }),
    show(
      "Vertical",
      "shape",
      {
        w: 1,
        h: 4,
        display: "line",
        points: [
          [1, 0],
          [1, 8],
        ],
        style: "{borderColor: #color.red}",
      },
      { width: 8 },
    ),
    show("Diagonal", "shape", {
      w: 8,
      h: 4,
      display: "line",
      points: [
        [0, 8],
        [16, 0],
      ],
      style: "{arrowEnd: true}",
    }),
  );
  page.row(
    show("A polyline", "shape", {
      w: 8,
      h: 4,
      display: "line",
      points: [
        [0, 8],
        [4, 0],
        [10, 6],
        [16, 2],
      ],
      style: "{borderColor: #color.blue, borderWidth: 1}",
    }),
    show("Rounded corners", "shape", {
      w: 8,
      h: 4,
      display: "line",
      points: [
        [0, 8],
        [4, 0],
        [10, 6],
        [16, 2],
      ],
      style: "{borderWidth: 1, borderRadius: 6}",
    }),
    show("Closed and filled", "shape", {
      w: 8,
      h: 4,
      display: "line",
      closed: true,
      points: [
        [0, 8],
        [8, 0],
        [16, 8],
      ],
      style: "{boxBackground: #color.green}",
    }),
    show(
      "A star",
      "shape",
      {
        w: 4,
        h: 4,
        display: "line",
        closed: true,
        points: [
          [4, 0],
          [5, 3],
          [8, 3],
          [6, 5],
          [7, 8],
          [4, 6],
          [1, 8],
          [2, 5],
          [0, 3],
          [3, 3],
        ],
        style: "{boxBackground: #color.yellow, borderColor: #color.orange}",
      },
      { width: 8 },
    ),
  );
  page.row(
    group("A card: a rectangle behind text", 12, 4, (canvas, x, y) => {
      const card = canvas.add("shape", x, y, {
        w: 12,
        h: 4,
        style: "{borderRadius: 6, boxBackground: #color.paper, borderColor: #color.blue, borderWidth: 1}",
      });
      canvas.add("text", x + 1, y + 1, { w: 10, h: 2, z: 1, content: "Inside a card", style: style(12, "bold", "center") });
      return card;
    }),
    show("sc_shape_on, used beside", "checkbox", { w: 1, h: 1, name: "sc_shape_on" }, { width: 8, value: true }),
    show("Visible when sc_shape_on", "shape", { w: 8, h: 4, display: "ellipse", visibleWhen: "sc_shape_on", style: "{boxBackground: #color.pink}" }),
  );
}

function markupOptions() {
  return [
    createOption("s", "Small"),
    createOption("m", '${"Medium"; style: {fontStyle: "italic"}}'),
    createOption("l", '${"Large"; display: "tag", style: {background: #color.green}}'),
  ];
}

function addMarkupPage(sheet: Sheet) {
  const page = addPage(sheet, "Markup & tags");
  page.heading("Markup & tags");
  page.note(
    'Select text in a textarea or template field: the toolbar above it (or Ctrl+B / Ctrl+I / Ctrl+U) wraps the selection in one template string with a style, or styles the value around it. A tag is the display "tag" of a string or number.',
  );

  page.subheading("Markup");
  page.row(
    inline("Bold, italic and color", '${"Bold"; style: #style.bold}, ${"italic"; style: #style.italic}, ${"red"; style: {color: #color.red}}'),
    inline("A marker never makes a line taller", 'Some ${"marked words"; style: {background: #color.yellow}} in a line'),
  );
  page.row(
    show(
      "A marker continues across lines",
      "textarea",
      { w: 18, h: 3, style: style(10) },
      { value: 'Text ${"with a long marked passage that wraps onto the next line"; style: {background: #color.lime}} and more' },
    ),
    show("Markup in a text element", "text", {
      w: 18,
      h: 3,
      content: 'A ${"bold"; style: #style.bold} and ${"marked"; style: {background: #color.cyan}} word',
      style: style(10),
    }),
  );

  page.subheading("Tags");
  page.row(
    inline("A string as a tag", 'Race ${"Elf"; display: "tag"}, level ${3; display: "tag"}'),
    inline(
      "background: the tag",
      '${"Fire"; display: "tag", style: {background: #color.red}} ${"Ice"; display: "tag", style: {background: #color.cyan}} ${"Gold"; display: "tag", style: {background: #color.yellow}}',
    ),
  );
  page.row(
    inline("color: the text of the tag", '${"Rare"; display: "tag", style: {background: #color.ink, color: #color.amber}}'),
    inline("With icons and swatches", '${#icon.heart + " 12"; display: "tag", style: {background: #color.pink}} ${#color.blue + " Blue"; display: "tag"}'),
  );
  page.row(
    inline("tooltip: tap the tag", '${"Bonus"; display: "tag", tooltip: "One bonus action per turn."}'),
    inline("A rich tooltip from a textarea", '${"Quest"; display: "tag", style: {background: #color.amber}, tooltip: mku_quest}'),
  );
  page.row(
    show("Markup in option labels", "choice", { w: 18, h: 2, name: "mku_size", display: "segment", options: markupOptions() }, { value: "m" }),
    show("As a dropdown", "choice", { w: 8, h: 2, name: "mku_size_dropdown", options: markupOptions() }, { width: 18, value: "l" }),
  );

  page.subheading("Named textareas keep their markup");
  page.row(
    show(
      "The textarea mku_quest",
      "textarea",
      { w: 38, h: 2, name: "mku_quest", style: style(10) },
      {
        value:
          'Quest ${"Find the gem"; style: #style.bold} ${"urgent"; display: "tag", style: {background: #color.red}} @{mku_done = true;} @{mku_steps = 2; display: "progress", max: 5, buttons} @{mku_dice = 2; buttons}',
      },
    ),
  );
  page.row(show(`${code("${mku_quest}")} in a text: controls are read-only`, "text", { w: 38, h: 2, content: "${mku_quest}", style: style(10) }));
  page.row(expression("+ keeps the markup", '${mku_quest + "!"}', 18), expression("Compared part by part", "${mku_quest == mku_quest}", 18));
}

function addOptionMapPage(sheet: Sheet) {
  const page = addPage(sheet, "Option maps");
  page.heading("Option maps");
  page.note(
    code(
      "Besides name: value entries, the options of ${…} and @{…} take maps: any entry that is no option name is an expression whose map supplies options. Entries apply from left to right, later ones win, and styles merge by property.",
    ),
  );

  page.subheading("Maps in variables");
  page.row(
    inline("Declared once", '@{opt_tag = {display: "tag", style: {background: #color.purple}}} @{opt_meter = {display: "progress", max: 5, segments: 1}}', 38),
  );
  page.row(inline("A value with an option map", '${"Arcane"; opt_tag}'), inline("A control with an option map", "@{opt_hp = 3; opt_meter, buttons}"));

  page.subheading("Combining");
  page.row(
    inline("Written options after the map", '${"Bold"; opt_tag, style: {fontWeight: "bold"}}'),
    inline("Later entries win", '${"Red"; opt_tag, style: {background: #color.red}}'),
  );
  page.row(
    inline("A condition picks the map", '${"Low"; opt_hp < 3 ? opt_tag : {}} ${"High"; opt_hp >= 3 ? opt_tag : {}}'),
    inline("A map literal", '${"Literal"; {display: "tag", tooltip: "From a map literal."}}'),
  );
}

function addOptionLabelPage(sheet: Sheet) {
  const page = addPage(sheet, "Option labels");
  page.heading("Option labels");
  page.note("Option labels render like text: colors become swatches, also when + joins them with text.");
  page.row(
    show("Labels with swatches", "choice", { w: 8, h: 2, name: "sty_label_dropdown", options: colorOptions() }, { value: "g" }),
    show(
      "In radio buttons",
      "choice",
      { w: 12, h: 2, name: "sty_label_radio", display: "radio", orientation: "horizontal", options: colorOptions() },
      { value: "r" },
    ),
    show("In segments", "choice", { w: 14, h: 2, name: "sty_label_segment", display: "segment", options: colorOptions() }, { value: "b" }),
  );
  page.row(
    inline("Colors as inline labels", '@{sty_pick = "g"; options: {r: #color.red, g: #color.green, b: #color.blue}}'),
    inline("Mixed labels as radio buttons", '@{sty_mood = "ok"; display: "radio", options: {ok: "Fine", bad: #color.red}}'),
  );
  page.row(
    inline("Colors with text as labels", '@{sty_joined = "r"; options: {r: #color.red + " Red!", g: #color.green, b: #color.blue}}'),
    inline("Colors with text as segments", '@{sty_seg = "g"; display: "segment", options: {r: #color.red + " Red", g: #color.green + " Green"}}'),
  );
  page.row(
    inline("+ joins colors and text", '${#color.red + " Red, " + #color.green + " Green"}'),
    inline("Joined colors in a style", '${#color.red + #color.blue + " cold"; style: {fontWeight: "bold"}}'),
  );
}

const SHOWCASE_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#7c3aed" d="M12 1 3 12l9 11 9-11z"/><path fill="#f59e0b" d="M12 6l-4 6 4 6 4-6z"/></svg>';
const SHOWCASE_ICON_FILE = "aca054237813fb1b29a75b3476fbcee12b00e71033732d72ecef4928f9ebeae0";

const SHOWCASE_CREST =
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path fill="#b91c1c" d="M16 2 4 6v9c0 7 5 12 12 15 7-3 12-8 12-15V6z"/><path fill="#facc15" d="M16 8l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z"/></svg>';
const SHOWCASE_CREST_FILE = "dd4e0eb49bae25152c1d6a8cffbcea410136b30515db87aef7af52f98c0b4506";
const SHOWCASE_MAP =
  "iVBORw0KGgoAAAANSUhEUgAAABgAAAAQCAIAAACDRijCAAAAVElEQVR42mOYfPSvddM3ZESeCANVTAGKMFDFFBQXUehHBqqYAjUIlwqlbiVMhMtcBqymYDUCGREbawQNIjbWSDIIX6wRbxCBWCPSIDrG2mheQxYBANnGcLXIsxtRAAAAAElFTkSuQmCC";
const SHOWCASE_MAP_FILE = "c0875689a859a35899bee980c97beccf6abf8cd57e9a6b85757adf3cbc8fc7d6";
const SHOWCASE_LOST_FILE = "0".repeat(64);

export const SHOWCASE_FILES: EmbeddedFiles = {
  [SHOWCASE_ICON_FILE]: `data:image/svg+xml;base64,${btoa(SHOWCASE_ICON)}`,
  [SHOWCASE_CREST_FILE]: `data:image/svg+xml;base64,${btoa(SHOWCASE_CREST)}`,
  [SHOWCASE_MAP_FILE]: `data:image/png;base64,${SHOWCASE_MAP}`,
};

function iconOptions() {
  return [createOption("a", "${#icon.sword} Attack"), createOption("d", "${#icon.shield} Defend"), createOption("h", "${#icon.potion} Heal")];
}

function addIconPage(sheet: Sheet) {
  sheet.resources.icons.push({ key: "ico_gem", file: SHOWCASE_ICON_FILE });
  const page = addPage(sheet, "Icons");
  page.heading("Icons");
  page.note(
    "#icon.key renders an icon in the text color (or the style color), as large as a swatch or a checkbox. The Icons tab of the Resources dialog lists the built-in icons and the sheet's own SVG icons.",
  );

  page.subheading("Built-in icons");
  page.row(
    inline("Icons in running text", "${#icon.heart} ${#icon.sword} ${#icon.shield} ${#icon.d20} ${#icon.coins} ${#icon.arrow_up}"),
    inline("+ joins icons and text", '${#icon.heart + " 12 HP, " + #icon.coins + " 30 gold"}'),
  );
  page.row(
    inline("An icon in its style color", "${#icon.fireball; style: {color: #color.red}} ${#icon.ice; style: {color: #color.blue}}"),
    show("In an element with a style", "text", { w: 18, h: 2, content: "${#icon.shield} Armor 15", style: "{fontSize: 14, color: #color.blue}" }),
  );
  page.row(
    inline("Chosen by a condition", "Alive @{ico_alive = true;} ${ico_alive ? #icon.heartbeat : #icon.skull}"),
    inline("Stored in a variable", "@{ico_mark = #icon.star}${ico_mark} ${ico_mark} ${ico_mark}"),
  );
  page.row(
    inline("Lined up with swatches and checkboxes", "Icon ${#icon.heart} swatch ${#color.red} box @{true;}"),
    inline("Compared by key", "${#icon.d20 == #icon.d20} ${#icon.d20 == #icon.d6}"),
  );

  page.subheading("Custom icons");
  page.row(
    inline("A sheet icon, drawn as a silhouette", "${#icon.ico_gem} Gem ${#icon.ico_gem; style: {color: #color.purple}}"),
    inline("Larger with the font size", '${#icon.ico_gem + " Big"; style: {fontSize: 16}}'),
  );

  page.subheading("Option labels");
  page.row(
    show("Icons in a dropdown", "choice", { w: 10, h: 2, name: "ico_action", options: iconOptions() }, { value: "a" }),
    show("In segments", "choice", { w: 18, h: 2, name: "ico_action_segment", display: "segment", options: iconOptions() }, { value: "d" }),
  );
  page.row(
    inline("Icons as inline labels", '@{ico_die = "d6"; options: {d6: #icon.d6, d8: #icon.d8, d20: #icon.d20}}'),
    inline("As radio buttons", '@{ico_rest = "camp"; display: "radio", options: {camp: #icon.campfire + " Camp", inn: #icon.castle + " Inn"}}'),
  );
}

function addImagePage(sheet: Sheet) {
  sheet.resources.images.push(
    { key: "img_map", source: { kind: "file", file: SHOWCASE_MAP_FILE }, description: "A lake in a meadow" },
    { key: "img_crest", source: { kind: "file", file: SHOWCASE_CREST_FILE }, description: "A red crest with a golden star" },
    { key: "img_link", source: { kind: "link", url: "https://images.invalid/dragon.png" }, description: "" },
    { key: "img_lost", source: { kind: "file", file: SHOWCASE_LOST_FILE }, description: "" },
  );
  const page = addPage(sheet, "Images");
  page.heading("Images");
  page.note(
    "#image.key is an image of the sheet: a file stored with it (PNG, JPEG, WebP, GIF, AVIF or SVG) or an https link. The Images tab of the Resources dialog lists them; drop or paste image files on the sheet in design mode to add image elements.",
    3,
  );

  page.subheading("Image element");
  page.row(
    show("fit: contain (default)", "image", { w: 8, h: 6, source: "#image.img_map", fit: "contain" }),
    show("fit: cover", "image", { w: 8, h: 6, source: "#image.img_map", fit: "cover" }),
    show("fit: stretch", "image", { w: 8, h: 6, source: "#image.img_map", fit: "stretch" }),
    show("An SVG image", "image", { w: 8, h: 6, source: "#image.img_crest" }),
  );
  page.row(
    group("Source chosen by an expression", 18, 6, (canvas, x, y) => {
      canvas.add("checkbox", x, y, { w: 1, h: 1, name: "img_show_crest" }, true);
      canvas.add("label", x + 1, y, { w: 8, h: 1, content: "Show the crest", style: style(9) });
      return canvas.add("image", x + 10, y, { w: 8, h: 6, source: "img_show_crest ? #image.img_crest : #image.img_map" });
    }),
    show("Empty: only a placeholder in design mode", "image", { w: 18, h: 6, source: "" }),
  );

  page.subheading("Errors");
  page.row(
    show("A link that does not load", "image", { w: 8, h: 4, source: "#image.img_link" }),
    show("A missing file", "image", { w: 8, h: 4, source: "#image.img_lost" }),
    show("Unknown image", "image", { w: 8, h: 4, source: "#image.img_unknown" }),
    show("Source that is no image", "image", { w: 8, h: 4, source: "1 + 1" }),
  );
}

function addInlineImagePage(sheet: Sheet) {
  const page = addPage(sheet, "Inline images");
  page.heading("Inline images");
  page.note(
    `${code("${#image.key}")} shows an image in running text, at its natural size (never wider than the text) or sized with width and height in em. An image taller than the line makes the line grow to the next half grid line. verticalAlign places an image in its line: "bottom", "center" (default) or "top".`,
    3,
  );

  page.row(
    inline("Natural size", "Crest ${#image.img_crest} and map ${#image.img_map}", 18, 4),
    inline("width in em", "${#image.img_map; width: 6} Map", 18, 4),
  );
  page.row(
    inline("height in em, keeping the aspect ratio", "${#image.img_crest; height: 1} Crest ${#image.img_map; height: 1} Map"),
    inline(
      "Both, with fit",
      '${#image.img_map; width: 3, height: 3, fit: "cover"} cover ${#image.img_map; width: 3, height: 3, fit: "stretch"} stretch',
      18,
      4,
    ),
  );
  page.row(
    inline("In a tooltip", '${"Crest"; display: "tag", tooltip: #image.img_crest} (tap the tag)'),
    inline("Stored in a variable and compared", "@{img_mark = #image.img_crest}${img_mark; height: 1} ${img_mark == #image.img_crest}"),
  );
  page.row(
    show(
      "Images as option labels",
      "choice",
      { w: 18, h: 4, name: "img_choice", display: "radio", options: [createOption("map", "${#image.img_map}"), createOption("crest", "${#image.img_crest}")] },
      { value: "crest" },
    ),
    inline("Chosen inline, as segments", '@{img_pick = "map"; display: "segment", options: {map: #image.img_map, crest: #image.img_crest}}'),
  );

  page.row(
    inline('verticalAlign: "top"', 'Top ${#image.img_crest; height: 0.6, verticalAlign: "top"} ${#image.img_map; height: 3, verticalAlign: "top"} text', 11, 5),
    inline('"center" (default)', "Center ${#image.img_crest; height: 0.6} ${#image.img_map; height: 3} text", 11, 5),
    inline(
      'verticalAlign: "bottom"',
      'Bottom ${#image.img_crest; height: 0.6, verticalAlign: "bottom"} ${#image.img_map; height: 3, verticalAlign: "bottom"} text',
      11,
      5,
    ),
  );

  page.subheading("Errors");
  page.row(
    expression("An image cannot be joined", '${#image.img_map + " Map"}'),
    expression("Sizes must be positive", "${#image.img_map; width: 0}"),
    expression("Unknown fit", '${#image.img_map; fit: "fill"}'),
  );
  page.row(
    expression("No display for images", '${#image.img_map; display: "tag"}'),
    expression("height is for images", "${1; height: 2}"),
    expression("Unknown image", "${#image.img_unknown}"),
  );
  page.row(expression("Unknown verticalAlign", '${#image.img_map; verticalAlign: "baseline"}'));
}

function addTablePage(sheet: Sheet) {
  sheet.resources.tables.push(
    {
      key: "tbl_weapons",
      matching: "exact",
      columns: [
        { key: "key", label: "", type: "text" },
        { key: "name", label: "Weapon", type: "text" },
        { key: "damage", label: "Damage", type: "text" },
        { key: "weight", label: "Weight (lb)", type: "number" },
        { key: "heavy", label: "Heavy", type: "boolean" },
        { key: "icon", label: "", type: "icon" },
        { key: "color", label: "", type: "color" },
      ],
      rows: [
        ["sword", "Longsword", "1d8", 3, false, "sword", "blue"],
        ["axe", "Greataxe", "1d12", 7, true, "axe", "red"],
        ["dagger", "Dagger", "1d4", 1, false, "dagger", null],
        ["club", "Club", "1d4", null, null, null, null],
      ],
    },
    {
      key: "tbl_proficiency",
      matching: "threshold",
      columns: [
        { key: "level", label: "Level", type: "number" },
        { key: "bonus", label: "Bonus", type: "number" },
        { key: "title", label: "", type: "text" },
      ],
      rows: [
        [1, 2, "Novice"],
        [5, 3, "Adept"],
        [9, 4, "Expert"],
        [13, 5, "Master"],
        [17, 6, "Legend"],
      ],
    },
  );
  const page = addPage(sheet, "Tables");
  page.heading("Tables");
  page.note(
    "#table.key.column[value] looks a value up in a table of the Tables tab: the first row whose key column (the first column, or the one named before a colon) equals the value – or, for a threshold table, the row with the largest key not above it.",
    3,
  );

  page.subheading("Exact lookups");
  page.row(
    expression("A value of a row", '${#table.tbl_weapons.damage["axe"]}'),
    expression("By another column", '${#table.tbl_weapons.key[name: "Dagger"]}'),
    expression("A row as a map", '${#table.tbl_weapons["sword"].name}'),
  );
  page.row(
    expression("Icon and color cells", '${#table.tbl_weapons.icon["axe"]; style: {color: #table.tbl_weapons.color["axe"]}}'),
    expression("A Yes/No cell", '${#table.tbl_weapons.heavy["axe"] ? "Heavy" : "Light"}'),
    expression("A number cell", '${#table.tbl_weapons.weight["sword"] * 2} lb'),
  );
  page.row(
    inline(
      "Looked up by a choice",
      '@{tbl_pick = "sword"; options: {sword: "Sword", axe: "Axe", dagger: "Dagger"}} ${#table.tbl_weapons.icon[tbl_pick]} ${#table.tbl_weapons.damage[tbl_pick]}',
      38,
    ),
  );

  page.subheading("Threshold lookups");
  page.row(
    inline("The largest level not above the value", "Level @{tbl_level = 7; min: 1, max: 20} – bonus +${#table.tbl_proficiency.bonus[tbl_level]}", 24),
    expression("Another column", "${#table.tbl_proficiency.title[12]}"),
  );

  page.subheading("Errors");
  page.row(
    expression("Unknown table", "${#table.monsters[1]}"),
    expression("A column needs a lookup", "${#table.tbl_weapons.damage}"),
    expression("Unknown column", '${#table.tbl_weapons.speed["axe"]}'),
  );
  page.row(
    expression("No matching row", '${#table.tbl_weapons.damage["bow"]}'),
    expression("An empty cell", '${#table.tbl_weapons.weight["club"]}'),
    expression("Below the first threshold", "${#table.tbl_proficiency.bonus[0]}"),
  );
  page.row(
    expression("Threshold by a text column", '${#table.tbl_proficiency.level[title: "Expert"]}'),
    expression("Threshold by text", '${#table.tbl_proficiency.bonus["a"]}'),
  );
}

function addRichTextPage(sheet: Sheet) {
  const page = addPage(sheet, "Rich text");
  page.heading("Rich text");
  page.note(
    code(
      'Every string is a template: ${…} and @{…} inside "…" are evaluated. The built-in styles (Styles tab, editable) are what the markup toolbar sets: references first, then a map of their own properties.',
    ),
    3,
  );

  page.subheading("Built-in styles");
  page.row(
    inline(
      "Span styles",
      '${"Bold"; style: #style.bold}, ${"italic"; style: #style.italic}, ${"underlined"; style: #style.underline}, ${"struck"; style: #style.strike} and ${"small"; style: #style.small}',
      38,
    ),
  );
  page.row(
    inline("References first, then a map", '${"Bold italic red"; style: #style.bold + #style.italic + {color: #color.red}}'),
    show("Element style: underline and strikethrough", "text", {
      w: 18,
      h: 2,
      content: "Underlined and struck",
      style: "{underline: true, strikethrough: true}",
    }),
  );

  page.subheading("Template strings");
  page.row(
    inline(code("${…} inside a string"), '${"HP ${7 * 2} of ${20}"; style: #style.bold}'),
    inline("Controls in a string stay operable", '${"Arrows: @{12;} left"; style: #style.italic}'),
  );
  page.row(
    inline("A tooltip with a template", '${"Bonus"; display: "tag", tooltip: "Adds ${2 + 1} to the roll"}'),
    inline("Escapes stay text", '${"Write \\${x} or \\@{y}"}'),
  );
  page.row(
    show("Option labels with icons", "choice", {
      w: 18,
      h: 2,
      name: "rt_weapon",
      display: "segment",
      options: [createOption("sword", "${#icon.sword} Sword"), createOption("axe", "${#icon.axe} Axe")],
    }),
    expression("Strings in a condition", '${true ? "${#icon.heart} alive" : "gone"}', 18),
  );

  page.subheading("Named textareas keep their blocks");
  page.row(
    show(
      "The textarea rt_gear",
      "textarea",
      { w: 12, h: 4, name: "rt_gear", style: style(10) },
      { value: '${"Gear"; style: #style.h3}\n${"Dagger"; style: #style.bullet1}\n${"Rope"; style: #style.bullet1}' },
    ),
    show(`${code("${rt_gear}")} in a text element`, "text", { w: 12, h: 4, content: "${rt_gear}", style: style(10) }),
    show("In a label: spans", "label", { w: 10, h: 4, content: "${rt_gear}", style: style(10) }),
  );

  page.subheading("Errors");
  page.row(
    inline("A declaration outside a wrapper string", '${true ? "@{rt_x = 1}" : ""}'),
    show("A block in a label is a span", "label", { w: 18, h: 2, content: '${"Heading"; style: #style.h1} in a label', style: style(10) }),
  );
}

function addBlockPage(sheet: Sheet) {
  const page = addPage(sheet, "Blocks & lists");
  page.heading("Blocks & lists");
  page.note(
    "A style with block: true puts its value on lines of its own in textareas, text elements, tooltips and template cells of tables. A block with a marker is a list item; consecutive counters count up per indent. Elsewhere a block is a span.",
    3,
  );

  page.subheading("Headings, quotes and callouts");
  page.row(
    inline("Headings", '${"Heading 1"; style: #style.h1}\n${"Heading 2"; style: #style.h2}\n${"Heading 3"; style: #style.h3}\nText', 18, 7),
    inline(
      "Quote, callout and separator",
      '${"A quote"; style: #style.quote}\n${"A callout"; style: #style.callout}\n${""; style: #style.separator}\nAfter the rule',
      18,
      7,
    ),
  );

  page.subheading("Lists");
  page.row(
    inline(
      "Bullets in three levels",
      '${"Weapons"; style: #style.bullet1}\n${"Sword"; style: #style.bullet2}\n${"Bow"; style: #style.bullet2}\n${"Arrows"; style: #style.bullet3}\n${"Armor"; style: #style.bullet1}',
      18,
      6,
    ),
    inline(
      "Numbers count up per level",
      '${"Draw"; style: #style.number1}\n${"Pick"; style: #style.number2}\n${"Keep"; style: #style.number2}\n${"Play"; style: #style.number1}\n\n${"Again"; style: #style.number1}',
      18,
      6,
    ),
  );
  page.row(
    inline(
      "markerStart and custom markers",
      '${"Fifth"; style: #style.number1 + {markerStart: 5}}\n${"Sixth"; style: #style.number1}\n${"Dash"; style: {block: true, marker: "–", indent: 1}}\n${"Icon"; style: {block: true, marker: #icon.heart, indent: 1}}',
      18,
      5,
    ),
    inline("A list inside a quote", '${"Remember:\n${"Rest"; style: #style.bullet1}\n${"Eat"; style: #style.bullet1}"; style: #style.quote}', 18, 5),
  );

  page.subheading("Block boxes");
  page.row(
    inline(
      "borderSides and textAlign",
      '${"A ruled heading"; style: #style.h3 + {borderSides: {bottom}, borderWidth: 0.5}}\n${"Centered"; style: {block: true, textAlign: "center"}}',
      18,
      4,
    ),
    show("borderSides on an element", "textarea", { w: 18, h: 2, style: "{borderSides: {bottom}, borderWidth: 0.5}" }, { value: "A line to write on" }),
  );
  page.row(
    show("Blocks in a text element", "text", {
      w: 18,
      h: 4,
      content: '${"Title"; style: #style.h2}\n${"First"; style: #style.bullet1}\n${"Second"; style: #style.bullet1}',
      style: style(10),
    }),
  );
}

function addTableTextPage(sheet: Sheet) {
  sheet.resources.tables.push({
    key: "tbl_spells",
    matching: "exact",
    columns: [
      { key: "key", label: "", type: "text" },
      { key: "name", label: "Spell", type: "text" },
      { key: "level", label: "Level", type: "number" },
      { key: "ritual", label: "Ritual", type: "boolean" },
      { key: "effect", label: "Effect", type: "template" },
    ],
    rows: [
      ["fire_bolt", "Fire Bolt", 0, false, '${"1d10"; style: #style.bold} fire damage, charges @{3;}'],
      ["shield", "Shield", 1, false, '${"+5 AC"; style: #style.bold} until your turn ${"Reaction"; display: "tag"}'],
      ["detect", "Detect Magic", 1, true, '${"Sense magic"; style: #style.bullet1}\n${"10 minutes"; style: #style.bullet1}'],
      ["broken", "Broken", 9, false, "A declaration: @{tt_x = 1}"],
    ],
  });
  const page = addPage(sheet, "Tables in text");
  page.heading("Tables in text");
  page.note(
    "#table.key alone is a table value: in a textarea, text element or tooltip it is drawn as a block. A Template column holds rich text; its controls change the cell in the table.",
    3,
  );

  page.subheading("Rendered tables");
  page.row(inline("A table in a textarea", "Spells:\n${#table.tbl_spells}\nAfter the table", 38, 9));
  page.row(
    show("In a quote, indented", "textarea", { w: 18, h: 8, style: style(10) }, { value: '${"${#table.tbl_proficiency}"; style: #style.quote + {indent: 1}}' }),
    show("In a text element", "text", { w: 18, h: 7, content: "${#table.tbl_proficiency}", style: style(10) }),
  );

  page.subheading("Template cells and table values");
  page.row(expression("A lookup of a template cell: controls are read-only", '${#table.tbl_spells.effect["fire_bolt"]}', 38));
  page.row(inline("A table chosen by a condition", "@{tt_big = false;} ${tt_big ? #table.tbl_weapons : #table.tbl_proficiency}", 38, 8));

  page.subheading("Errors");
  page.row(
    expression("A table cannot be joined", '${#table.tbl_weapons + "!"}', 12),
    show("In a label", "label", { w: 12, h: 2, content: "${#table.tbl_weapons}", style: style(10) }),
    expression("As a tag", '${#table.tbl_weapons; display: "tag"}', 10),
  );
}

function addErrorPage(sheet: Sheet) {
  const page = addPage(sheet, "Errors");
  page.heading("Errors");
  page.note(
    "Faulty parts are marked red in design mode and show a ? in fill mode. Every element with problems has a red badge; tapping it lists the messages. The Variables dialog lists all variables with their errors.",
  );

  page.row(expression("Syntax error", "${1 +}"), expression("Unknown variable", "${dragons}"), expression("Unknown function", "${roll(6)}"));
  page.row(expression("Wrong argument count", "${abs(1, 2)}"), expression("Type error", '${gold - "a"}'), expression("Division by zero", "${gold / 0}"));
  page.row(
    expression("Unknown map key", "${prices.axe}"),
    expression("Access on a value that is no map", "${gold.amount}"),
    expression("Error in a dependency", "${err_broken + 1}"),
  );
  page.row(
    inline("Reserved name", "@{floor = 1}", 11),
    inline("Declared twice", "@{err_twice = 1} @{err_twice = 2}", 11),
    inline("Cycle", "@{err_a = err_b + 1} @{err_b = err_a + 1}", 11),
  );
  page.row(
    inline("The broken dependency", "@{err_broken = 1 / 0}", 11),
    inline("Duplicate option", "@{err_option = 1; min: 0, min: 1}", 11),
    expression("Unknown option in an option map", '${"x"; {colour: 1}}'),
  );
  page.row(
    expression("Unknown color", "${#color.crimson}"),
    expression("Unknown tab", "${#sound.horn}"),
    expression("Color as a key", '${ {a: 1}[#color.red + "a"] }'),
  );
  page.row(
    expression("Unknown style property", "${1; style: {colour: #color.red}}"),
    expression("textAlign is for elements", '${1; style: {textAlign: "end"}}'),
    expression("Display that does not fit", '${"x"; display: "progress"}'),
  );
  page.row(
    expression("A boolean is no tag", '${true; display: "tag"}'),
    expression("A map is no tag", '${ {a: 1}; display: "tag"}'),
    expression("A tooltip needs a tag", '${"x"; tooltip: "y"}'),
  );

  page.row(
    show("Element style that is no map", "text", { w: 11, h: 2, content: "Styled", style: "#color.red" }),
    show("Text with markup as a key", "text", { w: 11, h: 2, content: "${ {a: 1}[err_marked] }" }),
    show("Unknown color in the Style field", "text", { w: 11, h: 2, content: "Styled", style: "{color: #color.crimson}" }),
  );
  page.row(
    expression("Unknown icon", "${#icon.dragon_egg}"),
    expression("An icon is no color", "${1; style: {color: #icon.heart}}"),
    show("err_marked, used as a key", "textarea", { w: 11, h: 2, name: "err_marked" }, { value: '${"a"; style: {fontWeight: "bold"}}' }),
  );
}

function addVisibilityPage(sheet: Sheet) {
  const page = addPage(sheet, "Visibility & groups");
  const spells = createGroup("vis_spells", 'vis_tab == "spells"');
  const broken = createGroup("vis_broken", "vis_tab ==");
  sheet.resources.groups.push(spells, broken, createGroup("vis_empty"));
  const anonymous = crypto.randomUUID();

  page.heading("Visibility & groups");
  page.note(
    "Elements and named groups have a Visible when condition. Hidden elements keep their values; design mode hides them too unless Show hidden elements is on. The Groups tab also lists vis_empty, a named group without elements.",
    3,
  );

  page.row(
    show(
      "A segment choice switches the tabs below",
      "choice",
      {
        w: 18,
        h: 2,
        name: "vis_tab",
        display: "segment",
        options: [createOption("attacks", "Attacks"), createOption("spells", "Spells"), createOption("notes", "Notes")],
      },
      { value: "spells" },
    ),
  );
  page.row(
    group("Three tabs on one area: a text and a textarea with a condition each, and the named group vis_spells", 38, 4, (canvas, x, y) => {
      const attacks = canvas.add("text", x, y, { w: 38, h: 4, content: "Longsword +5, 1d8 + 3 slashing", visibleWhen: 'vis_tab == "attacks"' });
      canvas.add("text", x, y, { w: 30, h: 4, z: 1, content: "Fire Bolt, Mage Hand, Shield", group: spells.id });
      canvas.add("checkbox", x + 31, y, { w: 1, h: 1, z: 1, name: "vis_concentrating", group: spells.id });
      canvas.add("text", x + 33, y, { w: 5, h: 1, z: 1, content: "Focus", style: style(8), group: spells.id });
      canvas.add("textarea", x, y, { w: 38, h: 4, z: 2, style: style(10), visibleWhen: 'vis_tab == "notes"' }, "Notes about the adventure.");
      return attacks;
    }),
  );
  page.row(
    show("Shows the text on its right", "checkbox", { w: 1, h: 1, name: "vis_extra" }, { width: 11, value: true }),
    show("Visible when vis_extra", "text", { w: 11, h: 2, content: "Extra details", visibleWhen: "vis_extra" }),
    show("This label stays: its number is hidden (visible when false)", "number", { w: 11, h: 2, name: "vis_secret", visibleWhen: "false" }),
  );
  page.row(
    group("An anonymous group: selected and moved as one in design mode", 18, 2, (canvas, x, y) => {
      const label = canvas.add("text", x, y, { w: 10, h: 2, content: "Gold", group: anonymous });
      canvas.add("number", x + 11, y, { w: 7, h: 2, name: "vis_gold", group: anonymous });
      return label;
    }),
  );
  page.subheading("Errors");
  page.row(
    show("Condition without a boolean result: stays visible", "text", { w: 18, h: 2, content: "Visible when 1 + 1", visibleWhen: "1 + 1" }),
    group("Group vis_broken with a broken condition: its badge sits at the group", 18, 2, (canvas, x, y) => {
      const first = canvas.add("text", x, y, { w: 8, h: 2, content: "Still", group: broken.id });
      canvas.add("text", x + 10, y, { w: 8, h: 2, content: "visible", group: broken.id });
      return first;
    }),
  );
}

function addEnabledWhenPage(sheet: Sheet) {
  const page = addPage(sheet, "Enabled when");
  page.heading("Enabled when");
  page.note(
    "Every fillable element has an Enabled when condition (first tab of its dialog), every inline control the option enabled. While it is false, the value cannot be changed by hand – it stays readable, and functions may still change it.",
    3,
  );

  page.row(
    show("en_unlocked switches the examples on this page", "checkbox", { w: 1, h: 1, name: "en_unlocked" }, { width: 18 }),
    show(
      "Number, enabledWhen: en_unlocked",
      "number",
      { w: 6, h: 2, name: "en_number", stepButtons: true, enabledWhen: "en_unlocked" },
      { width: 18, value: 4 },
    ),
  );
  page.row(
    show(
      "Progress bar",
      "number",
      { w: 8, h: 2, name: "en_bar", display: "progress", stepButtons: true, enabledWhen: "en_unlocked" },
      { width: 11, value: 12 },
    ),
    show("Checkbox", "checkbox", { w: 1, h: 1, name: "en_checkbox", enabledWhen: "en_unlocked" }, { width: 5, value: true }),
    show(
      "Choice as segments",
      "choice",
      { w: 18, h: 2, name: "en_choice", display: "segment", options: sizeOptions(), enabledWhen: "en_unlocked" },
      { width: 18, value: "m" },
    ),
  );
  page.row(
    show(
      "A textarea is locked as a whole, its inline controls too",
      "textarea",
      { w: 18, h: 3, style: style(10), enabledWhen: "en_unlocked" },
      { value: "Torches: @{en_torches = 2; buttons}\nLit: @{en_lit = true;}" },
    ),
    show("enabledWhen: false – only buttons change it", "number", { w: 6, h: 2, name: "en_locked", enabledWhen: "false" }, { width: 18, value: 7 }),
  );

  page.subheading("Inline in a textarea");
  page.row(
    inline("enabled: an expression", "Arrows: @{en_arrows = 5; min: 0, buttons, enabled: en_unlocked}"),
    inline("On a checkbox and a choice", 'Lit @{en_lamp = true; enabled: en_unlocked} @{en_size = "s"; options: {s, l}, enabled: en_unlocked}'),
  );
  page.row(
    inline("Without a name", 'Rage: @{2; display: "progress", max: 5, buttons, enabled: false}'),
    inline("Error: enabled needs a value", "Bolts: @{en_bolts = 1; enabled}"),
  );

  page.subheading("Errors: the control stays enabled");
  page.row(
    show("Condition without a boolean result", "number", { w: 4, h: 2, name: "en_no_boolean", enabledWhen: "1 + 1" }, { width: 11, value: 3 }),
    show("Unknown variable in the condition", "checkbox", { w: 1, h: 1, name: "en_unknown", enabledWhen: "en_missing" }, { width: 11 }),
    expression("Error: enabled in a rendered value", "${1; enabled: true}", 12),
  );
}

const SHOWCASE_FUNCTIONS: Sheet["resources"]["functions"] = [
  {
    name: "take_damage",
    description: "Lowers a value, never below zero",
    params: [
      { name: "target", ref: true },
      { name: "amount", ref: false },
    ],
    body: "// never below zero\ntarget -= amount\nif (target <= 0) {\n  target = 0\n  @fb_down = true\n}",
  },
  {
    name: "heal",
    description: "Raises the hit points up to their maximum",
    params: [{ name: "amount", ref: false }],
    body: "@fb_hp = min(@fb_hp + amount, @fb_hp_max)\nif (@fb_hp > 0) {\n  @fb_down = false\n}",
  },
  {
    name: "shoot",
    description: "Uses an arrow and rolls to hit",
    params: [{ name: "arrows", ref: true }],
    body: "take_damage(arrows, 1)\n@fb_roll = random(1, 20) + @fb_bonus",
  },
  {
    name: "long_rest",
    description: "Restores hit points and arrows",
    params: [],
    body: "heal(@fb_hp_max)\n@fb_arrows = 20",
  },
  {
    name: "share_gold",
    description: "Splits the gold among the party",
    params: [{ name: "members", ref: false }],
    body: "@fb_share = floor(@fb_gold / members)",
  },
  {
    name: "broken",
    description: "Writes a variable that does not exist",
    params: [],
    body: "@fb_mana = 3",
  },
];

function addFunctionPage(sheet: Sheet) {
  const page = addPage(sheet, "Functions & buttons");
  sheet.resources.functions.push(
    ...SHOWCASE_FUNCTIONS.map((sheetFunction) => ({ ...sheetFunction, params: sheetFunction.params.map((param) => ({ ...param })) })),
  );

  page.heading("Functions & buttons");
  page.note(
    "Functions (Functions tab of the resources) change values; a button runs one in fill mode. A run is one undo step, and an error changes nothing: the button shakes and a message names the line.",
    3,
  );

  page.row(
    inline("Values the functions change: fixed declarations are rewritten", "HP @{fb_hp = 12} of @{fb_hp_max = 20}, down @{fb_down = false;}", 26, 2),
    show("fb_arrows", "number", { w: 4, h: 2, name: "fb_arrows", max: "20", stepButtons: true }, { width: 10, value: 5 }),
  );
  page.row(
    show("take_damage(fb_hp, 3)", "button", { w: 8, h: 2, label: "Take 3 damage", function: "take_damage", arguments: { target: "fb_hp", amount: "3" } }),
    show(`Label with icon and value: heal(fb_heal)`, "button", {
      w: 8,
      h: 2,
      label: "${#icon.heart} Heal ${fb_heal}",
      function: "heal",
      arguments: { amount: "fb_heal" },
    }),
    show("fb_heal", "number", { w: 4, h: 2, name: "fb_heal", min: "1", max: "10" }, { width: 8, value: 4 }),
    show("Styled: background green", "button", {
      w: 8,
      h: 2,
      label: "Heal 10",
      function: "heal",
      arguments: { amount: "10" },
      style: "{background: #color.green}",
    }),
  );
  page.row(
    show("Enabled when fb_arrows > 0; a call and random", "button", {
      w: 8,
      h: 2,
      label: "${#icon.bow} Shoot",
      function: "shoot",
      arguments: { arrows: "fb_arrows" },
      enabledWhen: "fb_arrows > 0",
    }),
    show("fb_roll: random(1, 20) + fb_bonus", "number", { w: 4, h: 2, name: "fb_roll", max: "40" }, { width: 8, value: 0 }),
    show("fb_bonus", "number", { w: 4, h: 2, name: "fb_bonus", max: "10" }, { width: 8, value: 3 }),
    show("With a confirmation", "button", {
      w: 8,
      h: 2,
      label: "${#icon.campfire} Long rest",
      function: "long_rest",
      confirmation: "Take a long rest? Hit points and arrows are restored.",
    }),
  );

  page.subheading("Errors");
  page.row(
    show("New button: no function", "button", { w: 8, h: 2, label: "Button" }),
    show("Missing argument", "button", { w: 8, h: 2, label: "Hit", function: "take_damage", arguments: { target: "fb_hp" } }),
    show("Function with errors", "button", { w: 8, h: 2, label: "Cast", function: "broken" }),
    show("Not assignable: fb_hp_max * 2", "button", {
      w: 8,
      h: 2,
      label: "Drain",
      function: "take_damage",
      arguments: { target: "fb_doubled", amount: "1" },
    }),
  );
  page.row(
    group("Runtime error: division by zero (fb_members is 0)", 18, 2, (canvas, x, y) => {
      canvas.add("number", x, y, { w: 4, h: 2, name: "fb_members", max: "6" }, 0);
      return canvas.add("button", x + 5, y, { w: 8, h: 2, label: "Share gold", function: "share_gold", arguments: { members: "fb_members" } });
    }),
    inline("Gold and share", "Gold @{fb_gold = 90}, share @{fb_share = 0}", 18, 2),
  );
  page.row(inline("A computed declaration is not assignable (Drain above)", "Twice the maximum: @{fb_doubled = fb_hp_max * 2}", CONTENT_WIDTH, 2));
}

function addLayoutPage(sheet: Sheet) {
  const page = addPage(sheet, "Layout", false);
  page.heading("Layout");
  page.note("This page hides its name (showName: false in the sheet settings). Elements sit on a grid of 5 mm cells and may overlap.");

  page.row(
    group("Elements may overlap: a small text (higher z) inside a textarea", 18, 4, (canvas, x, y) => {
      const notes = canvas.add("textarea", x, y, { w: 18, h: 4, style: style(10) }, "Write anything here.");
      canvas.add("text", x + 12, y + 3, { w: 5, h: 1, z: 1, content: "Notes", style: style(7, "bold", "end") });
      return notes;
    }),
  );
}

export function createShowcaseSheet(): Sheet {
  const sheet = createSheet("Showcase");
  sheet.name = "Showcase";
  sheet.layout.pages = [];

  addTextPage(sheet);
  addNumberPage(sheet);
  addNumberFormatPage(sheet);
  addProgressPage(sheet);
  addCheckboxPage(sheet);
  addChoicePage(sheet);
  addTextareaPage(sheet);
  addStylePage(sheet);
  addBoxStylePage(sheet);
  addNamedStylePage(sheet);
  addShapePage(sheet);
  addMarkupPage(sheet);
  addOptionMapPage(sheet);
  addOptionLabelPage(sheet);
  addIconPage(sheet);
  addImagePage(sheet);
  addInlineImagePage(sheet);
  addTablePage(sheet);
  addTableTextPage(sheet);
  addRichTextPage(sheet);
  addBlockPage(sheet);
  addErrorPage(sheet);
  addVisibilityPage(sheet);
  addEnabledWhenPage(sheet);
  addFunctionPage(sheet);
  addLayoutPage(sheet);

  return sheet;
}
