"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { cartStore } from "../store";

/** Tells the cart whose it is, and keeps it in step with other tabs and devices. Renders nothing. */
export function CartSession({ userId }: { userId: string | null }) {
  const router = useRouter();

  useEffect(() => cartStore.connect(userId), [userId]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Only a tab that stays in view for a second asks the server. Hidden ones would all ask at once, and one that is
    // closed right away could take a just renewed session token with it, which signs the buyer out.
    const catchUp = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (document.visibilityState !== "visible") return;
        cartStore.sync();
        // Loading the header again says who signed in, and that connects the account's cart.
        if (cartStore.signedInElsewhere()) router.refresh();
      }, 1000);
    };
    window.addEventListener("storage", catchUp);
    document.addEventListener("visibilitychange", catchUp);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("storage", catchUp);
      document.removeEventListener("visibilitychange", catchUp);
    };
  }, [router]);

  return null;
}
