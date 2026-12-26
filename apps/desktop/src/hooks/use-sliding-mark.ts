import { useLayoutEffect, useRef } from "react";
import { prefersLessMotion } from "@/lib/motion";

interface Place {
  x: number;
  y: number;
  width: number;
}

/**
 * Lets the mark of a choice slide over from the last one. The chosen button holds an element with
 * `data-mark`, whose transform starts at its upper left corner.
 */
export function useSlidingMark<E extends HTMLElement>(value: string) {
  const group = useRef<E>(null);
  const last = useRef<{ value: string; place: Place } | null>(null);

  useLayoutEffect(() => {
    const mark = group.current?.querySelector<HTMLElement>("[data-mark]");
    const button = mark?.parentElement;

    if (!mark || !button) {
      return;
    }

    const { offsetLeft, offsetTop, offsetWidth } = button;
    const place = { x: offsetLeft, y: offsetTop, width: offsetWidth };
    const before = last.current;
    last.current = { value, place };

    if (before && before.value !== value && place.width > 0 && !prefersLessMotion()) {
      const move = `translate(${before.place.x - place.x}px, ${before.place.y - place.y}px)`;
      const from = `${move} scaleX(${before.place.width / place.width})`;
      mark.animate([{ transform: from }, { transform: "none" }], {
        duration: 200,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      });
    }
  }, [value]);

  return group;
}
