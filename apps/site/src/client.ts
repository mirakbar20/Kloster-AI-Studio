import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/onest";
import "@fontsource-variable/sofia-sans-condensed";
import "./styles.css";
import { setUpAds } from "./client/ads";
import { setUpDemo } from "./client/demo";
import { setUpDownloads } from "./client/downloads";
import { setUpNewYear } from "./client/new-year";
import { setUpReveal } from "./client/reveal";

setUpNewYear();
setUpReveal();
document.querySelectorAll<HTMLElement>("[data-demo]").forEach(setUpDemo);
void setUpDownloads();
setUpAds();

const account = document.querySelector<HTMLElement>("[data-account]");

if (account) {
  void import("./client/account").then(({ setUpAccount }) => setUpAccount(account));
}
