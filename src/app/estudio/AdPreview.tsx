"use client";
import { Check, Download, Heart, MessageCircle, Send, Sparkles, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { StudioAd, StudioStatus } from "@/lib/studioShared";

export const ratio = (f: string) => f.replace(":", " / ");

/** The ad where people will see it: among news articles (native), in the feed or in Stories (Meta). */
export function AdPreview({ ad, angle, fileName, onClose, onChange, onVary }: { ad: StudioAd; angle: string; fileName: string; onClose: () => void; onChange: (p: { status?: StudioStatus; headline?: string }) => Promise<void>; onVary: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [headline, setHeadline] = useState(ad.headline ?? "");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const img = `/api/assets/${ad.assetId}`;
  const dirty = headline.trim() !== (ad.headline ?? "");
  const act = async (p: { status?: StudioStatus; headline?: string }) => {
    setSaving(true);
    await onChange(dirty ? { headline, ...p } : p);
    setSaving(false);
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      aria-label="Prévia do anúncio"
      className="m-auto max-h-[94dvh] w-[min(860px,94vw)] overflow-y-auto rounded-2xl border border-line bg-panel p-0 text-zinc-200 backdrop:bg-black/70"
    >
      <div className="grid md:grid-cols-[1fr_300px]">
        <div className="flex items-center justify-center bg-bg p-5 md:p-8">
          {ad.pipeline === "native" ? <NativeFrame img={img} format={ad.format} headline={headline} /> : ad.format === "9:16" ? <StoryFrame img={img} /> : <FeedFrame img={img} format={ad.format} />}
        </div>
        <div className="flex flex-col gap-5 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium text-zinc-100">{ad.product}</p>
              <p className="mt-0.5 text-sm text-muted">
                {angle} · {ad.format}
              </p>
            </div>
            <button className="text-muted hover:text-zinc-100" aria-label="Fechar" onClick={() => ref.current?.close()}>
              <X size={18} />
            </button>
          </div>
          {ad.pipeline === "native" && (
            <label className="block">
              <span className="mb-1.5 flex justify-between text-sm">
                Headline <span className={`text-xs ${headline.length > 75 ? "text-warn" : "text-faint"}`}>{headline.length}/75</span>
              </span>
              <textarea className="input" rows={3} maxLength={150} value={headline} onChange={(e) => setHeadline(e.target.value)} />
              {dirty && (
                <button className="btn-ghost mt-2 w-full py-1.5 text-xs" disabled={saving} onClick={() => act({ headline })}>
                  Salvar headline
                </button>
              )}
            </label>
          )}
          {ad.pipeline === "meta" && <p className="text-sm text-muted">Confira os textos da imagem antes de publicar. A IA pode errar palavras ou detalhes do produto.</p>}
          <div className="mt-auto space-y-2">
            {ad.status === "review" && (
              <button className="btn-primary w-full" disabled={saving} onClick={() => act({ status: "approved" })}>
                <Check size={16} /> Aprovar
              </button>
            )}
            <button className="btn-ghost w-full" onClick={onVary}>
              <Sparkles size={15} /> Criar variações
            </button>
            <a className="btn-ghost w-full" href={img} download={fileName}>
              <Download size={15} /> Baixar
            </a>
            {ad.status !== "discarded" && (
              <button className="btn w-full text-bad hover:bg-bad/10" disabled={saving} onClick={() => act({ status: "discarded" })}>
                <Trash2 size={15} /> Descartar
              </button>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}

/* eslint-disable @next/next/no-img-element */
const Bar = ({ w }: { w: string }) => <span className="block h-2 rounded bg-[#dfe1e6]" style={{ width: w }} />;

function NativeFrame({ img, format, headline }: { img: string; format: string; headline: string }) {
  return (
    <div className="w-full max-w-[420px] rounded-xl bg-white p-4 text-[#16181d]">
      <div className="mb-3 flex justify-between text-xs text-[#5c6170]">
        <span>Recomendado para você</span>
        <span>Patrocinado</span>
      </div>
      <img src={img} alt="Imagem do anúncio" className="w-full rounded-md object-cover" style={{ aspectRatio: ratio(format) }} />
      <p className="mt-2.5 text-[17px] font-semibold leading-snug">{headline || <span className="font-normal text-[#7a7f8c]">Escreva a headline ao lado</span>}</p>
      <div aria-hidden className="mt-5 grid grid-cols-2 gap-3">
        {[0, 1].map((i) => (
          <div key={i} className="space-y-2">
            <span className="block rounded-md bg-[#eceef2]" style={{ aspectRatio: ratio(format) }} />
            <Bar w="95%" />
            <Bar w="60%" />
          </div>
        ))}
      </div>
    </div>
  );
}

function FeedFrame({ img, format }: { img: string; format: string }) {
  return (
    <div className="w-full max-w-[360px] overflow-hidden rounded-xl bg-white text-[#16181d]">
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <span className="h-8 w-8 rounded-full bg-[#dfe1e6]" />
        <span className="text-[13px] leading-tight">
          <b className="font-semibold">Sua marca</b>
          <span className="block text-xs text-[#5c6170]">Patrocinado</span>
        </span>
      </div>
      <img src={img} alt="Imagem do anúncio" className="w-full object-cover" style={{ aspectRatio: ratio(format) }} />
      <div className="flex items-center justify-between bg-[#f1f2f5] px-3 py-2.5 text-[13px] font-semibold">
        Saiba mais <span aria-hidden>›</span>
      </div>
      <div aria-hidden className="flex gap-4 px-3 py-3">
        <Heart size={21} />
        <MessageCircle size={21} />
        <Send size={21} />
      </div>
    </div>
  );
}

function StoryFrame({ img }: { img: string }) {
  return (
    <div className="relative w-full max-w-[270px] overflow-hidden rounded-[26px] border-4 border-[#23252f]">
      <img src={img} alt="Imagem do anúncio" className="w-full object-cover" style={{ aspectRatio: "9 / 16" }} />
      <div aria-hidden className="absolute inset-x-3 top-3 text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.7)]">
        <span className="block h-0.5 rounded bg-white/80" />
        <span className="mt-2 flex items-center gap-2 text-xs">
          <span className="h-6 w-6 rounded-full bg-white/80" /> Sua marca · Patrocinado
        </span>
      </div>
      <span className="absolute inset-x-0 bottom-4 mx-auto w-fit rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black">Saiba mais</span>
    </div>
  );
}
