import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useStickToBottom } from "@/hooks/use-stick-to-bottom";

const original = window.ResizeObserver;
let grow: () => void = () => {};

class ResizeObserverStub {
  constructor(callback: () => void) {
    grow = callback;
  }
  observe() {}
  disconnect() {}
}

function Harness({ chat = "one" }: { chat?: string }) {
  const { scrollerRef, contentRef, onScroll, onClickCapture } = useStickToBottom(chat);

  return (
    <div
      ref={scrollerRef}
      data-testid="scroller"
      onScroll={onScroll}
      onClickCapture={onClickCapture}
    >
      <div ref={contentRef}>
        <button type="button" aria-expanded={false}>
          Details
        </button>
      </div>
    </div>
  );
}

function setHeights(element: HTMLElement, scrollHeight: number) {
  Object.defineProperty(element, "scrollHeight", { configurable: true, value: scrollHeight });
  Object.defineProperty(element, "clientHeight", { configurable: true, value: 500 });
}

describe("useStickToBottom", () => {
  beforeEach(() => {
    window.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
  });

  afterEach(() => {
    window.ResizeObserver = original;
  });

  it("follows new content at the end but not after the reader scrolled up", () => {
    const { rerender } = render(<Harness />);
    const scroller = screen.getByTestId("scroller");

    setHeights(scroller, 1_000);
    grow();
    expect(scroller.scrollTop).toBe(1_000);

    scroller.scrollTop = 100;
    fireEvent.scroll(scroller);
    setHeights(scroller, 1_400);
    grow();
    expect(scroller.scrollTop).toBe(100);

    rerender(<Harness chat="two" />);
    expect(scroller.scrollTop).toBe(1_400);
  });

  it("stays put when the reader opens a section", () => {
    render(<Harness />);
    const scroller = screen.getByTestId("scroller");
    setHeights(scroller, 1_000);
    grow();

    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    setHeights(scroller, 1_600);
    grow();
    expect(scroller.scrollTop).toBe(1_000);
  });
});
