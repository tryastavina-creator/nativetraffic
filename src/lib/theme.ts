/** Chosen on the menu and kept on this device. "auto" follows the phone or computer. */
export type ThemeChoice = "light" | "dark" | "auto";
export const THEME_KEY = "nt_theme";
export const THEME_BG = { light: "#f6f8f5", dark: "#04090a" };

/** Runs before the first paint, so the page never flashes the other theme. Dark until someone chooses. */
export const THEME_SCRIPT = `(function(){var t="dark";try{var c=localStorage.getItem("${THEME_KEY}");if(c==="light"||(c==="auto"&&matchMedia("(prefers-color-scheme: light)").matches))t="light"}catch(e){}document.documentElement.dataset.theme=t})()`;
