const RESTING = {
  boxShadow: "0 0 0 0 transparent, 0 0 0 0 transparent",
  backgroundColor: "transparent",
  borderRadius: "var(--highlight-radius)",
};

const PEAK = {
  boxShadow: "0 0 0 var(--highlight-gap) var(--highlight-tint), 0 0 0 calc(var(--highlight-gap) + var(--highlight-ring-width)) var(--highlight-ring)",
  backgroundColor: "var(--highlight-tint)",
  borderRadius: "var(--highlight-radius)",
};

export function pulse(element: Element) {
  element.animate([RESTING, PEAK, RESTING], { duration: 1000, iterations: 3, easing: "ease-in-out" });
}
