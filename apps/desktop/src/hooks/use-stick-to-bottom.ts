import { useCallback, useLayoutEffect, useRef, type MouseEvent } from "react";

const NEAR_BOTTOM_PX = 96;

/**
 * Follows new content only while the reader is already at the end. Scrolling up, or opening a
 * section, keeps the view where the reader put it.
 */
export function useStickToBottom(resetKey: unknown) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const followRef = useRef(true);

  const toBottom = useCallback(() => {
    const scroller = scrollerRef.current;

    if (scroller) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }, []);

  const follow = useCallback(() => {
    followRef.current = true;
    toBottom();
  }, [toBottom]);

  useLayoutEffect(() => {
    follow();
  }, [follow, resetKey]);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const content = contentRef.current;

    if (!scroller || !content || typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver(() => {
      if (followRef.current) {
        toBottom();
      }
    });
    observer.observe(content);
    observer.observe(scroller);

    return () => observer.disconnect();
  }, [toBottom]);

  return {
    scrollerRef,
    contentRef,
    follow,
    onScroll: () => {
      const scroller = scrollerRef.current;

      if (scroller) {
        followRef.current =
          scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < NEAR_BOTTOM_PX;
      }
    },
    onClickCapture: (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("[aria-expanded]")) {
        followRef.current = false;
      }
    },
  };
}
