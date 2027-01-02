"use client";
import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PlatformLogo } from "./PlatformLogo";
import { SECTIONS } from "./nav";

/** Search over the pages: ⌘K / Ctrl+K from anywhere. */
export function CommandMenu({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(!open);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Ir para uma página"
      overlayClassName="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm"
      contentClassName="fixed left-1/2 top-[18vh] z-[71] w-[min(560px,calc(100vw-32px))] -translate-x-1/2 overflow-hidden rounded-2xl border border-line bg-panel shadow-pop"
    >
      <Command.Input placeholder="Ir para…" className="w-full border-b border-line bg-transparent px-5 py-4 text-base outline-none placeholder:text-faint" />
      <Command.List className="max-h-[50vh] overflow-y-auto p-2">
        <Command.Empty className="px-3 py-8 text-center text-sm text-muted">Nenhuma página com esse nome.</Command.Empty>
        {SECTIONS.map((s) => (
          <Command.Group
            key={s.label}
            heading={s.label}
            className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-faint"
          >
            {s.items.map((i) => (
              <Command.Item
                key={i.href}
                value={i.label}
                keywords={i.words?.split(" ")}
                onSelect={() => {
                  setOpen(false);
                  router.push(i.href);
                }}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-muted data-[selected=true]:bg-brand/10 data-[selected=true]:text-zinc-100"
              >
                {i.logo ? <PlatformLogo id={i.logo} size={18} /> : <i.icon size={18} strokeWidth={1.6} aria-hidden />}
                {i.label}
              </Command.Item>
            ))}
          </Command.Group>
        ))}
      </Command.List>
    </Command.Dialog>
  );
}
