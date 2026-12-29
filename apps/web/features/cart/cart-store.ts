import { type AccountLine, type CartLine, MAX_CART_LINES } from "@feria/contracts";
import {
  CART_KEY,
  addLine,
  clampQuantity,
  parseCart,
  removeLines,
  requoteCart,
  setQuantity as withQuantity,
  type QuoteFn,
  type RequoteResult,
} from "./cart";

export type CartResult = { ok: true; lines: AccountLine[] } | { ok: false; error: string };

/** What the store asks the server. Every cart call answers with the whole account cart. */
export interface CartApi {
  load(): Promise<CartResult>;
  add(variantId: string, quantity: number): Promise<CartResult>;
  setQuantity(variantId: string, quantity: number): Promise<CartResult>;
  remove(variantId: string): Promise<CartResult>;
  merge(lines: { variantId: string; quantity: number }[]): Promise<CartResult>;
  quote: QuoteFn;
}

export interface CartState {
  /** "loading" until it is known who is signed in and what their cart holds. */
  status: "loading" | "ready" | "failed";
  lines: CartLine[];
  /** Variants the buyer unticked: they stay in the cart but are not ordered. */
  skipped: string[];
  /** Why the cart did not load, or why the last change was undone. */
  error: string | null;
}

type BrowserStorage = Pick<Storage, "getItem" | "setItem">;

/** For `connect`: there is a session, but the server could not say whose. */
export const UNKNOWN_USER = "unknown";

const SKIPPED_KEY = "marketplace.cart.skipped";
const SIGNED_IN_KEY = "marketplace.signed-in";
const OFFLINE = "Không kết nối được máy chủ, vui lòng thử lại.";
const OTHER_ACCOUNT = "Tài khoản đăng nhập vừa thay đổi, vui lòng thử lại.";
const FULL = `Giỏ hàng đã đầy (${MAX_CART_LINES} sản phẩm); hãy xoá bớt sản phẩm rồi thêm lại.`;

/** When storage is blocked or full, what should be kept lives for this page only. */
function keep(storage: BrowserStorage | null, key: string, value: string) {
  try {
    storage?.setItem(key, value);
  } catch {}
}

/**
 * One cart for every page, with two homes: a guest's cart lives in the browser, a signed-in buyer's on the
 * server. `connect` says which one it is. Free of React and Next so it can be tested on its own.
 */
export function createCartStore({ api, local, session }: { api: CartApi; local: () => BrowserStorage | null; session: () => BrowserStorage | null }) {
  let state: CartState = { status: "loading", lines: [], skipped: [], error: null };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<CartState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };

  /** undefined until the page knows who is signed in, null for a guest. */
  let owner: string | null | undefined;
  let ownerKnown = () => {};
  const known = new Promise<void>((resolve) => (ownerKnown = resolve));

  // --- The guest's cart. When storage is blocked or full its text stays the same, and the cart lives for this page only.
  let guest: CartLine[] = [];
  let guestText: string | null = null;

  function readGuest(): CartLine[] {
    const text = local()?.getItem(CART_KEY) ?? null;
    if (text !== guestText) {
      guestText = text;
      guest = parseCart(text);
    }
    return guest;
  }

  function writeGuest(lines: CartLine[]) {
    keep(local(), CART_KEY, JSON.stringify(lines));
    guestText = local()?.getItem(CART_KEY) ?? null;
    guest = lines;
    if (owner === null) set({ lines });
  }

  // --- The account's cart: what the server last answered, under the changes it has not confirmed yet.
  let server: AccountLine[] = [];
  /** Quantities shown but not confirmed; 0 removes the line. */
  const wanted = new Map<string, number>();
  const shown = (): CartLine[] =>
    server.flatMap((line) => {
      const quantity = wanted.get(line.variantId) ?? line.quantity;
      return quantity === 0 ? [] : [{ ...line, quantity }];
    });

  let queue: Promise<unknown> = Promise.resolve();
  /** One request at a time: each answer is the whole cart, so an older one must never overtake a newer one. */
  function call(request: () => Promise<CartResult>): Promise<CartResult> {
    const account = owner;
    const answer = queue.then(async (): Promise<CartResult> => {
      // Never send what one account asked for with the session of another.
      if (owner !== account) return { ok: false, error: OTHER_ACCOUNT };
      const result = await request().catch((): CartResult => ({ ok: false, error: OFFLINE }));
      if (result.ok && owner === account) {
        server = result.lines;
        set({ status: "ready", lines: shown(), error: state.status === "ready" ? state.error : null });
      }
      return result;
    });
    queue = answer;
    return answer;
  }

  /** The account's cart, after handing over what was put in the browser's cart before signing in. */
  async function fetchCart(): Promise<CartResult> {
    const account = owner;
    const brought = readGuest();
    if (brought.length === 0) return api.load();
    const result = await api.merge(brought.map(({ variantId, quantity }) => ({ variantId, quantity })));
    if (!result.ok) return result;
    const ids = brought.map((line) => line.variantId);
    writeGuest(removeLines(readGuest(), ids));
    if (owner === account) {
      // What the account already held is not what the buyer was about to order.
      const older = result.lines.map((line) => line.variantId).filter((id) => !ids.includes(id));
      skip([...new Set([...state.skipped, ...older])]);
    }
    return result;
  }

  async function reload(): Promise<void> {
    const account = owner;
    set({ status: "loading", lines: [], error: null });
    const result = await call(fetchCart);
    if (!result.ok && owner === account) set({ status: "failed", error: result.error });
  }

  /** Shows the quantity at once, then sends it. Of several quick changes to one line, only the last is sent. */
  async function change(variantId: string, quantity: number): Promise<void> {
    const sending = wanted.has(variantId);
    wanted.set(variantId, quantity);
    set({ lines: shown(), error: null });
    if (sending) return;

    const account = owner;
    let sent = quantity;
    let result: CartResult;
    do {
      result = await call(() => {
        sent = wanted.get(variantId) ?? sent;
        return sent === 0 ? api.remove(variantId) : api.setQuantity(variantId, sent);
      });
      if (owner !== account) return;
    } while (result.ok && (wanted.get(variantId) ?? sent) !== sent);

    wanted.delete(variantId);
    set({ lines: shown() });
    if (result.ok) return;
    set({ error: result.error });
    // The line may have changed elsewhere, so show what the server really has.
    void call(api.load);
  }

  function skip(variantIds: string[]) {
    keep(session(), SKIPPED_KEY, JSON.stringify(variantIds));
    set({ skipped: variantIds });
  }

  function readSkipped(): string[] {
    try {
      const saved: unknown = JSON.parse(session()?.getItem(SKIPPED_KEY) ?? "[]");
      return Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : [];
    } catch {
      return [];
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** Whose cart to show: a user id, or null for a guest. Signing in takes the guest's cart along. */
    connect(userId: string | null) {
      if (userId === owner) return;
      if (owner === undefined) set({ skipped: readSkipped() });
      // Going from an account to UNKNOWN_USER, or back, is an outage and not a sign-out: the choice stays.
      else if (owner !== null && owner !== UNKNOWN_USER && userId !== UNKNOWN_USER) skip([]);
      owner = userId;
      keep(local(), SIGNED_IN_KEY, userId === null ? "" : "1");
      server = [];
      wanted.clear();
      if (userId === null) set({ status: "ready", lines: readGuest(), error: null });
      else void reload();
      ownerKnown();
    },

    /** Whether this page still shows a guest although another tab has signed in since it was loaded. */
    signedInElsewhere: () => owner === null && local()?.getItem(SIGNED_IN_KEY) === "1",

    /** Tries again after the account's cart could not be loaded. */
    reload,

    /** Picks up what other tabs and devices did. A failure changes nothing on screen. */
    sync() {
      if (owner === null) set({ lines: readGuest() });
      else if (owner !== undefined) void call(fetchCart);
    },

    /** Asks for current prices and what is still sold. Rejects when that cannot be found out. */
    async refresh(): Promise<RequoteResult> {
      if (owner === null) {
        const { changed, unavailable } = await requoteCart(readGuest(), api.quote);
        const prices = new Map(changed.map((change) => [change.variantId, change.to]));
        // Applied to the cart as it is now: quantities may have changed while waiting.
        if (changed.length) writeGuest(readGuest().map((line) => ({ ...line, unitPriceAmount: prices.get(line.variantId) ?? line.unitPriceAmount })));
        return { changed, unavailable };
      }
      const result = await call(fetchCart);
      if (!result.ok) throw new Error(result.error);
      return {
        changed: result.lines
          .filter((line) => line.available && line.addedUnitPriceAmount !== line.unitPriceAmount)
          .map((line) => ({ variantId: line.variantId, from: line.addedUnitPriceAmount, to: line.unitPriceAmount })),
        unavailable: result.lines.filter((line) => !line.available).map((line) => line.variantId),
      };
    },

    /** Resolves once the line is really in the cart: null, or the reason it was refused. */
    async add(line: CartLine): Promise<string | null> {
      await known;
      if (owner === null) {
        const lines = readGuest();
        const next = addLine(lines, line);
        if (next === lines) return FULL;
        writeGuest(next);
      } else {
        const result = await call(() => api.add(line.variantId, line.quantity));
        if (!result.ok) return result.error;
      }
      skip(state.skipped.filter((id) => id !== line.variantId));
      return null;
    },

    setQuantity(variantId: string, quantity: number) {
      if (owner === null) writeGuest(withQuantity(readGuest(), variantId, quantity));
      else void change(variantId, clampQuantity(quantity || 1));
    },

    remove(variantId: string) {
      if (owner === null) writeGuest(removeLines(readGuest(), [variantId]));
      else void change(variantId, 0);
    },

    skip,
    chooseOnly: (variantId: string) => skip(state.lines.map((line) => line.variantId).filter((id) => id !== variantId)),

    /** An order took these lines; the server already dropped them from the account's cart. */
    ordered(variantIds: string[]) {
      server = removeLines(server, variantIds);
      if (owner === null) writeGuest(removeLines(readGuest(), variantIds));
      else set({ lines: shown() });
      skip([]);
    },

    dismissError: () => set({ error: null }),
  };
}
