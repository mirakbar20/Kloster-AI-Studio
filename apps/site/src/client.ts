import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./styles.css";
import { setUpDemo } from "./client/demo";
import { setUpDownloads } from "./client/downloads";

document.querySelectorAll<HTMLElement>("[data-demo]").forEach(setUpDemo);
void setUpDownloads();
