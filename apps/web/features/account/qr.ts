import { encode } from "uqr";

export interface QrCode {
  size: number;
  /** SVG path data, one unit per square. */
  path: string;
}

/** Drawn here, never by an online service: the text holds the account's two-factor secret. */
export function qrCode(text: string): QrCode {
  const { data } = encode(text, { border: 4, ecc: "M" });
  const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return { size: data.length, path };
}
