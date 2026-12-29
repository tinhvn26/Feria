import { encode } from "uqr";
import { expect, it } from "vitest";
import { qrCode } from "./qr";

it("draws exactly the dark squares, x across and y down", () => {
  const text = "otpauth://totp/Feria:admin%40example.com?secret=GEZDGNBVGY3TQOJQ&issuer=Feria";
  const { data } = encode(text, { border: 4, ecc: "M" });
  const { size, path } = qrCode(text);
  const drawn = [...path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map(([, x, y]) => [Number(x), Number(y)]);
  expect(size).toBe(data.length);
  expect(drawn.every(([x, y]) => data[y][x])).toBe(true);
  expect(drawn).toHaveLength(data.flat().filter(Boolean).length);
});
