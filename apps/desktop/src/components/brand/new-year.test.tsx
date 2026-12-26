import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Helper } from "@/components/brand/helper";
import { NewYearCrew, NewYearSky } from "@/components/brand/new-year";
import { SettingsView } from "@/app/views/settings-view";
import { TooltipProvider } from "@/components/ui/tooltip";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const at = (date: Date) => vi.useFakeTimers({ now: date, toFake: ["Date"] });

beforeEach(() => {
  localStorage.clear();
  resetUIStoreForTests();
  useUIStore.setState({ language: "en" });
});
afterEach(() => vi.useRealTimers());

function Look() {
  return (
    <>
      <NewYearSky />
      <NewYearCrew />
      <div data-testid="helper">
        <Helper mode="ask" />
      </div>
    </>
  );
}

const helper = () => screen.getByTestId("helper").querySelector("img");

it("dresses the app in the season", () => {
  at(new Date(2026, 11, 31));
  render(<Look />);

  expect(screen.getByText("Happy New Year!")).toBeInTheDocument();
  expect(screen.getByTestId("new-year-lights")).toBeInTheDocument();
  expect(helper()).toHaveAttribute("src", "/brand/winter/ask.svg");
});

it("leaves nothing behind after the season", () => {
  at(new Date(2027, 0, 15));
  render(<Look />);

  expect(screen.queryByText("Happy New Year!")).not.toBeInTheDocument();
  expect(screen.queryByTestId("new-year-lights")).not.toBeInTheDocument();
  expect(helper()).toHaveAttribute("src", "/brand/ask.svg");
});

const settings = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <Look />
        <SettingsView />
      </TooltipProvider>
    </QueryClientProvider>,
  );

it("can be turned off in the settings and stays off", async () => {
  at(new Date(2026, 11, 26));
  settings();
  await userEvent.click(screen.getByRole("switch", { name: "New Year look" }));

  expect(screen.queryByText("Happy New Year!")).not.toBeInTheDocument();
  expect(helper()).toHaveAttribute("src", "/brand/ask.svg");
  expect(localStorage.getItem("kloster.ui.v1")).toContain('"newYearLook":false');
});

it("offers the switch only in the season", () => {
  at(new Date(2026, 9, 1));
  settings();
  expect(screen.queryByRole("switch", { name: "New Year look" })).not.toBeInTheDocument();
});
