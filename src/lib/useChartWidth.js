import { useLayoutEffect, useRef, useState } from "react";

/*
  A chart's drawing width, measured from the element it renders into.

  Charts used to draw in a fixed viewBox (e.g. 720 wide) and let the browser
  scale it to the page with its aspect ratio kept. Because their pixel height
  is fixed too, any other width got letterboxed: the drawing was centred with
  empty margins, so the hover line and tooltip, which map the mouse across
  the element's full width, drifted off the cursor. Drawing at the measured
  width keeps one viewBox unit equal to one CSS pixel: no centring, exact
  hover, and labels that stay their intended size on a phone.

  `fallback` is used until the first measurement, and in jsdom (no layout).
*/
export default function useChartWidth(fallback) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setWidth(w);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}
