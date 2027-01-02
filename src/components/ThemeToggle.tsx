"use client";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { THEME_BG, THEME_KEY, type ThemeChoice } from "@/lib/theme";

const OPTIONS: { id: ThemeChoice; label: string; icon: LucideIcon }[] = [
  { id: "light", label: "Claro", icon: Sun },
  { id: "dark", label: "Escuro", icon: Moon },
  { id: "auto", label: "Automático", icon: Monitor },
];
const EVENT = "nt-theme";

function read(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === "light" || v === "auto") return v;
  } catch {}
  return "dark";
}

function paint(choice: ThemeChoice) {
  const light = choice === "light" || (choice === "auto" && matchMedia("(prefers-color-scheme: light)").matches);
  const theme = light ? "light" : "dark";
  const html = document.documentElement;
  if (html.dataset.theme !== theme) {
    // Everything changes at once: without this, text fades slower than the background behind it.
    html.classList.add("theme-switching");
    html.dataset.theme = theme;
    void html.offsetHeight;
    html.classList.remove("theme-switching");
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_BG[theme]);
}

/** Light, dark or automatic. With the menu collapsed it is one button that goes to the next option. */
export function ThemeToggle({ slim }: { slim: boolean }) {
  // Empty until the saved choice is read, so no option lights up by mistake.
  const [choice, setChoice] = useState<ThemeChoice | null>(null);
  useEffect(() => {
    const sync = () => {
      const c = read();
      setChoice(c);
      paint(c);
    };
    sync();
    const system = matchMedia("(prefers-color-scheme: light)");
    system.addEventListener("change", sync);
    window.addEventListener("storage", sync);
    window.addEventListener(EVENT, sync);
    return () => {
      system.removeEventListener("change", sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener(EVENT, sync);
    };
  }, []);

  const pick = (c: ThemeChoice) => {
    setChoice(c);
    paint(c);
    try {
      localStorage.setItem(THEME_KEY, c);
      window.dispatchEvent(new Event(EVENT));
    } catch {}
  };

  if (slim) {
    const at = OPTIONS.findIndex((o) => o.id === (choice ?? "dark"));
    const now = OPTIONS[at];
    const next = OPTIONS[(at + 1) % OPTIONS.length];
    return (
      <button
        type="button"
        onClick={() => pick(next.id)}
        title={`Tema: ${now.label}`}
        aria-label={`Tema ${now.label}. Mudar para ${next.label}`}
        className="mt-3 flex h-10 items-center justify-center rounded-xl text-muted transition-colors hover:bg-lift/[0.04] hover:text-zinc-100"
      >
        <now.icon size={18} strokeWidth={1.6} aria-hidden />
      </button>
    );
  }
  return (
    <div role="group" aria-label="Tema" className="mt-3 flex gap-1 rounded-xl border border-line p-1">
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => pick(o.id)}
          aria-pressed={choice === o.id}
          aria-label={o.label}
          title={o.id === "auto" ? "Segue o celular ou o computador" : undefined}
          className={`flex h-9 items-center justify-center gap-1.5 flex-1 rounded-lg text-xs ${
            choice === o.id ? "bg-brand/15 font-medium text-brand" : "text-muted hover:text-zinc-100"
          }`}
        >
          <o.icon size={14} strokeWidth={1.8} aria-hidden />
          {o.id === "auto" ? "Auto" : o.label}
        </button>
      ))}
    </div>
  );
}
