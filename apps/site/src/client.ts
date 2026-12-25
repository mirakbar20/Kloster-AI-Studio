import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/onest";
import "@fontsource-variable/sofia-sans-condensed";
import "./styles.css";
import { setUpDemo } from "./client/demo";
import { setUpDownloads } from "./client/downloads";

document.querySelectorAll<HTMLElement>("[data-demo]").forEach(setUpDemo);
void setUpDownloads();
