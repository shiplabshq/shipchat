import { NextRequest, NextResponse } from "next/server";

/** Minimal initial avatar used by TruHuddle sandbox markup (`/api/avatar?name=…`). */
export function GET(req: NextRequest) {
  const name = req.nextUrl.searchParams.get("name")?.trim() || "?";
  const background = (req.nextUrl.searchParams.get("background") || "000000").replace(/[^0-9a-fA-F]/g, "").slice(0, 6) || "000000";
  const color = (req.nextUrl.searchParams.get("color") || "FFFFFF").replace(/[^0-9a-fA-F]/g, "").slice(0, 6) || "FFFFFF";
  const initial = [...name][0]?.toUpperCase() || "?";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#${background}"/><text x="48" y="48" dy="0.35em" text-anchor="middle" font-family="system-ui,sans-serif" font-size="42" font-weight="600" fill="#${color}">${escapeXml(initial)}</text></svg>`;
  return new NextResponse(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "public, max-age=86400",
    },
  });
}

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
