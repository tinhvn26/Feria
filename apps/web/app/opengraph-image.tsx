import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { commitments } from "@/features/policies/components/commitments";

export const alt = "Feria, sàn thương mại điện tử: miễn phí vận chuyển, trả tiền khi nhận hàng";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const font = (file: string) => readFile(join(process.cwd(), "assets/fonts", file));

// The site-wide link preview; product pages replace it with their own photo.
export default async function Image() {
  const [bold, medium] = await Promise.all([font("BeVietnamPro-Bold.ttf"), font("BeVietnamPro-Medium.ttf")]);
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "72px 80px", background: "#d73211", color: "white", fontFamily: "Be Vietnam Pro" }}>
        <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: -3, lineHeight: 1 }}>Feria</div>
        <div style={{ marginTop: 20, fontSize: 40, fontWeight: 500, opacity: 0.9 }}>Sàn thương mại điện tử</div>
        <div style={{ display: "flex", flexWrap: "wrap", marginTop: "auto", paddingTop: 36, borderTop: "2px solid rgba(255,255,255,0.35)" }}>
          {/* No icons: lucide-react components are client-only and cannot render here. */}
          {commitments.map(({ title, detail }) => (
            <div key={title} style={{ display: "flex", flexDirection: "column", width: "50%", marginTop: 12, marginBottom: 12 }}>
              <div style={{ fontSize: 32, fontWeight: 700 }}>{title}</div>
              <div style={{ fontSize: 24, fontWeight: 500, opacity: 0.9 }}>{detail}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Be Vietnam Pro", data: bold, weight: 700, style: "normal" },
        { name: "Be Vietnam Pro", data: medium, weight: 500, style: "normal" },
      ],
    },
  );
}
