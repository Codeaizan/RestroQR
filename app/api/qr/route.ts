import QRCode from "qrcode";
import { NextRequest } from "next/server";
import { readService } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("table");
  const state = await readService();
  const table = state.tables.find((item) => !item.retired && item.id === id);
  if (!table) return Response.json({ error: "Table not found." }, { status: 404 });
  const host = request.headers.get("host");
  const origin = process.env.APP_URL || (host ? request.nextUrl.protocol + "//" + host : request.nextUrl.origin);
  const url = new URL("/t/" + encodeURIComponent(table.id) + "/menu", origin);
  const qr = await QRCode.toBuffer(url.href, { width: 640, margin: 4, errorCorrectionLevel: "M" });
  return new Response(new Uint8Array(qr), {
    headers: { "Content-Type": "image/png", "Content-Disposition": 'inline; filename="table-' + table.id + '-qr.png"', "Cache-Control": "private, max-age=120" },
  });
}
