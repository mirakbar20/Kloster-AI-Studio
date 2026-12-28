import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/onest";
import "@fontsource/press-start-2p";
import "./styles.css";
import { setUpAds } from "./client/ads";
import { setUpDemo } from "./client/demo";
import { setUpDownloads } from "./client/downloads";
import { setUpLanguageMenu } from "./client/language-menu";
import { setUpMotionButtons } from "./client/motion";
import { setUpNewYear } from "./client/new-year";
import { setUpReveal } from "./client/reveal";

setUpNewYear();
setUpLanguageMenu();
setUpMotionButtons();
setUpReveal();
document.querySelectorAll<HTMLElement>("[data-demo]").forEach(setUpDemo);
void setUpDownloads();
setUpAds();

const world = document.querySelector<HTMLElement>("[data-world]");

if (world) {
  void Promise.all([
    import("./client/world"),
    import("./client/terminal"),
    import("./client/sign"),
  ]).then(([{ setUpWorld }, { setUpTerminal }, { setUpSign }]) => {
    const setDay = setUpWorld(world);
    const terminal = document.querySelector<HTMLElement>("[data-terminal]");
    const sign = document.querySelector<HTMLImageElement>("[data-sign]");

    if (terminal) {
      setUpTerminal(terminal, (day) => setDay?.(day));
    }

    if (sign) {
      void setUpSign(sign);
    }
  });
}

const account = document.querySelector<HTMLElement>("[data-account]");

if (account) {
  void import("./client/account").then(({ setUpAccount }) => setUpAccount(account));
}
