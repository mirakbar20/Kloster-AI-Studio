import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/onest";
import "@fontsource-variable/sofia-sans-condensed";
import "./styles.css";
import { setUpAds } from "./client/ads";
import { setUpDemo } from "./client/demo";
import { setUpDownloads } from "./client/downloads";
import { setUpNewYear } from "./client/new-year";

setUpNewYear();
document.querySelectorAll<HTMLElement>("[data-demo]").forEach(setUpDemo);
void setUpDownloads();
setUpAds();
