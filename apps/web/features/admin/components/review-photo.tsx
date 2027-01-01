"use client";

import { useState } from "react";
import Image from "next/image";
import { ImageOff } from "lucide-react";

/** Old requests can name a photo that the API has since cleaned up. */
export function ReviewPhoto({ src, alt }: { src: string; alt: string }) {
  const [gone, setGone] = useState(false);
  return gone ? (
    <ImageOff role="img" aria-label={`${alt} (không còn ảnh)`} className="absolute inset-0 m-auto size-5 text-zinc-300" strokeWidth={1.75} />
  ) : (
    <Image src={src} alt={alt} fill sizes="80px" className="object-cover" onError={() => setGone(true)} />
  );
}
