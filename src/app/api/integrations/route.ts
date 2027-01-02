import { NextResponse } from "next/server";
import { testConnection } from "@/lib/connectors";
import { MCP_TEMPLATE, PROVIDERS, getProvider } from "@/lib/registry";
import { renameHistory } from "@/lib/history";
import { archiveConnection, deleteConnection, getConnection, redact, restoreConnection, saveConnection, storageStatus } from "@/lib/store";
import type { Connection } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const st = await storageStatus();
  return NextResponse.json({
    providers: PROVIDERS,
    mcpTemplate: MCP_TEMPLATE,
    connections: st.connections.map(redact),
    storage: { backend: st.backend, production: st.production, unreadable: st.unreadable },
  });
}

export async function POST(req: Request) {
  try {
    return await upsert(req);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

async function upsert(req: Request) {
  const body = (await req.json()) as {
    id?: string;
    provider: string;
    credentials: Record<string, string>;
    /** true = add another account of the same source instead of replacing the first one. */
    newAccount?: boolean;
    accountName?: string;
  };
  const def = getProvider(body.provider);
  if (!def) return NextResponse.json({ error: "Provedor desconhecido" }, { status: 400 });
  // Connected by signing in or by the bot: a form post would erase the saved sign-in.
  if (!def.fields.length) return NextResponse.json({ error: "Esta conexão não usa chave." }, { status: 400 });

  const id =
    body.id ??
    (body.newAccount ? `${body.provider}:${Date.now().toString(36)}` : undefined) ??
    (body.provider === "mcp"
      ? `mcp:${(body.credentials.name || "server").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
      : body.provider);
  const existing = await getConnection(id);

  // Keep stored secrets when the form sends back the masked value.
  const credentials: Record<string, string> = {};
  for (const f of def.fields) {
    const v = (body.credentials[f.key] ?? "").trim();
    credentials[f.key] = v.startsWith("••••") ? (existing?.credentials[f.key] ?? "") : v;
    if (!f.optional && !credentials[f.key]) {
      return NextResponse.json({ error: `Campo obrigatório: ${f.label}` }, { status: 400 });
    }
  }

  if (body.provider === "shopify" && !credentials.accessToken && !(credentials.clientId && credentials.clientSecret)) {
    return NextResponse.json(
      { error: "Preencha o Client ID e o Client secret do app criado no Dev Dashboard da Shopify." },
      { status: 400 },
    );
  }
  if (body.provider === "shopify" && !/\.myshopify\.com$/i.test(credentials.shop.replace(/^https?:\/\//, "").replace(/\/.*$/, ""))) {
    return NextResponse.json(
      { error: "Use o domínio interno terminado em .myshopify.com (ex.: 0dbhhy-ry.myshopify.com), não o domínio público." },
      { status: 400 },
    );
  }

  // Keep tokens obtained through "Autorizar na Shopify" while the app stays the same.
  if (
    existing &&
    body.provider === "shopify" &&
    credentials.clientId === existing.credentials.clientId &&
    credentials.accessToken === existing.credentials.accessToken
  ) {
    credentials.refreshToken = existing.credentials.refreshToken ?? "";
    credentials.tokenExpiresAt = existing.credentials.tokenExpiresAt ?? "";
  }

  const conn: Connection = {
    id,
    provider: body.provider,
    label:
      body.provider === "mcp"
        ? credentials.name
        : body.accountName?.trim() || existing?.label || (id.includes(":") ? `${def.name} (outra conta)` : def.name),
    credentials,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  const result = await testConnection(conn);
  Object.assign(conn, {
    lastTestAt: new Date().toISOString(),
    lastTestOk: result.ok,
    lastTestMessage: result.message,
  });
  await saveConnection(conn);
  return NextResponse.json({ connection: redact(conn), result });
}

/**
 * Disconnect. Traffic accounts are archived (their spend history keeps counting in the reports);
 * ?purge=1 removes the credentials for good (the saved history still counts).
 */
export async function DELETE(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id obrigatório" }, { status: 400 });
  const conn = (await storageStatus()).connections.find((c) => c.id === id);
  if (conn && getProvider(conn.provider)?.category === "traffic" && !conn.archivedAt && u.searchParams.get("purge") !== "1") {
    const newId = await archiveConnection(id);
    if (newId) await renameHistory(id, newId);
    return NextResponse.json({ ok: true, archived: newId });
  }
  await deleteConnection(id);
  return NextResponse.json({ ok: true });
}

/** Reconnect an archived account. */
export async function PATCH(req: Request) {
  const { id } = (await req.json()) as { id?: string };
  if (!id) return NextResponse.json({ error: "id obrigatório" }, { status: 400 });
  await restoreConnection(id);
  return NextResponse.json({ ok: true });
}
