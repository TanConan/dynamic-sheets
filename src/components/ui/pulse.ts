export const PULSE_RING_WIDTH = "4px";

export function pulse(element: Element, ringWidth = PULSE_RING_WIDTH) {
  const ring = `0 0 0 ${ringWidth} color-mix(in oklch, var(--color-primary) 55%, transparent)`;
  element.animate(
    [
      { boxShadow: "0 0 0 0 transparent", backgroundColor: "transparent" },
      { boxShadow: ring, backgroundColor: "color-mix(in oklch, var(--color-primary) 14%, transparent)" },
      { boxShadow: "0 0 0 0 transparent", backgroundColor: "transparent" },
    ],
    { duration: 1000, iterations: 3, easing: "ease-in-out" },
  );
}
