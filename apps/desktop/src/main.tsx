import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/onest";
import "@fontsource/press-start-2p/latin-400.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/App";
import { noteScreenProblem } from "@/services/problems";
import "@/styles/globals.css";

window.addEventListener("error", (event) => noteScreenProblem(event.error));

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
