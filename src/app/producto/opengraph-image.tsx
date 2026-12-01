import { ImageResponse } from "next/og";
import { BRAND } from "./brand";

export const runtime = "edge";
export const alt = `${BRAND.name} · Gestión integral para complejos de pádel`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "#0B1018",
          color: "#F5F7FA",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 56, height: 56, borderRadius: 16, background: "#B9F64A", display: "flex" }} />
          <span style={{ fontSize: 40, fontWeight: 700 }}>{BRAND.name}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 26, letterSpacing: 6, color: "#B9F64A", fontWeight: 700 }}>CREADO DESDE ADENTRO DEL PÁDEL</span>
          <span style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.05, marginTop: 24 }}>Tu club es mucho más que una cancha.</span>
          <span style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.05, color: "#8C9BAB" }}>Tu sistema también debería serlo.</span>
        </div>
        <span style={{ fontSize: 26, color: "#8C9BAB" }}>{BRAND.concept}</span>
      </div>
    ),
    size
  );
}
