"use client";

import { useSyncExternalStore } from "react";
import { addToCart, loadCart, mergeCart, quoteLines, removeFromCart, setCartQuantity } from "./actions";
import { createCartStore } from "./cart-store";

function browserStorage(kind: "localStorage" | "sessionStorage"): Storage | null {
  try {
    return window[kind];
  } catch {
    return null; // storage disabled (privacy mode): the cart lives for this page only
  }
}

export const cartStore = createCartStore({
  api: { load: loadCart, add: addToCart, setQuantity: setCartQuantity, remove: removeFromCart, merge: mergeCart, quote: quoteLines },
  local: () => browserStorage("localStorage"),
  session: () => browserStorage("sessionStorage"),
});

/** The server cannot know the cart, so pages render it as "loading" until CartSession has run in the browser. */
const unknown = cartStore.getState();

export function useCart() {
  return useSyncExternalStore(cartStore.subscribe, cartStore.getState, () => unknown);
}
