"use client";
import { useState } from "react";
import { post } from "./SyncFlow";

/** Form of a connection made with a single key. */
export function ConnectKey({
  provider,
  name,
  field,
  label,
  failure,
  onSaved,
  onCancel,
}: {
  provider: string;
  name: string;
  field: string;
  label: string;
  failure?: string;
  onSaved: (ok: boolean) => void;
  onCancel?: () => void;
}) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(failure ?? "");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMessage("");
        try {
          const j = await post("/api/integrations", { provider, credentials: { [field]: key } });
          if (!j.result?.ok) setMessage(j.result?.message ?? "Chave não aceita.");
          onSaved(!!j.result?.ok);
        } catch (err) {
          setMessage((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="block">
        <span className="mb-1.5 block text-xs text-zinc-300">{label}</span>
        <input className="input" type="password" required value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} />
        <span className="mt-1 block text-xs text-faint">Fica criptografado no servidor.</span>
      </label>
      {message && (
        <p role="alert" className="mt-3 rounded-lg border border-bad/30 bg-bad/5 px-3 py-2 text-sm text-bad">
          {message.replace(/^./, (c) => c.toUpperCase())}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy}>
          {busy ? "Verificando…" : `Conectar ${name}`}
        </button>
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
