import { NextResponse } from "next/server";
import { friendlyError } from "@/lib/cache";
import { shopify } from "@/lib/connectors";
import { getConnection } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Products of the store that have a photo. */
export async function GET() {
  const conn = await getConnection("shopify");
  if (!conn) return NextResponse.json({ products: [], connected: false });
  try {
    const products = await shopify.listProducts(conn.credentials);
    return NextResponse.json({ products: products.filter((p) => p.images.length), connected: true });
  } catch (e) {
    return NextResponse.json({ products: [], connected: true, error: friendlyError("Shopify", e) });
  }
}
