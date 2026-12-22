import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/600.css";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/700.css";
import { mount } from "svelte";
import App from "./App.svelte";
import "./ui/app.css";
import { initPreferences } from "./ui/preferences.ts";
import "./ui/tokens.css";

// Apply stored UI preferences (theme, motion, text size, contrast) before render.
initPreferences();

const target = document.getElementById("app");
if (!target) {
  throw new Error("Missing #app mount element in index.html");
}

mount(App, { target });
