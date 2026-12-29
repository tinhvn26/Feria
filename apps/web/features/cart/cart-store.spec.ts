import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountLine, CartLine } from "@feria/contracts";
import { CART_KEY } from "./cart";
import { UNKNOWN_USER, createCartStore, type CartApi, type CartResult } from "./cart-store";

const line = (variantId: string, quantity = 1, extra: Partial<AccountLine> = {}): AccountLine => ({
  variantId,
  quantity,
  unitPriceAmount: 100,
  addedUnitPriceAmount: 100,
  available: true,
  productSlug: `p-${variantId}`,
  productName: `Product ${variantId}`,
  variantName: "M",
  imageUrl: null,
  shopId: "shop",
  shopName: "Shop",
  ...extra,
});

function browserStorage() {
  const items = new Map<string, string>();
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) };
}

/** Behaves like the API: keeps one cart and answers every call with all of it. */
function fakeApi(lines: AccountLine[] = []) {
  const server = { lines, refuse: null as string | null };
  const answer = (change: () => void): Promise<CartResult> => {
    if (server.refuse) return Promise.resolve({ ok: false, error: server.refuse });
    change();
    return Promise.resolve({ ok: true, lines: server.lines });
  };
  const put = (variantId: string, quantity: number) => {
    server.lines = server.lines.some((l) => l.variantId === variantId)
      ? server.lines.map((l) => (l.variantId === variantId ? { ...l, quantity } : l))
      : [...server.lines, line(variantId, quantity)];
  };
  const api = {
    load: vi.fn(() => answer(() => {})),
    add: vi.fn((variantId: string, quantity: number) =>
      answer(() => put(variantId, quantity + (server.lines.find((l) => l.variantId === variantId)?.quantity ?? 0))),
    ),
    setQuantity: vi.fn((variantId: string, quantity: number) => answer(() => put(variantId, quantity))),
    remove: vi.fn((variantId: string) => answer(() => (server.lines = server.lines.filter((l) => l.variantId !== variantId)))),
    merge: vi.fn((guest: { variantId: string; quantity: number }[]) => answer(() => guest.forEach((l) => put(l.variantId, l.quantity)))),
    quote: vi.fn<CartApi["quote"]>(async (quoted) => ({ ok: true, lines: quoted.map(({ variantId }) => ({ variantId, unitPriceAmount: 100 })) })),
  } satisfies CartApi;
  return { api, server };
}

/** Lets everything already asked for finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("cart store", () => {
  let local: ReturnType<typeof browserStorage>;
  let session: ReturnType<typeof browserStorage>;

  beforeEach(() => {
    local = browserStorage();
    session = browserStorage();
  });

  const open = (api: CartApi) => createCartStore({ api, local: () => local, session: () => session });
  const guestHas = (...lines: CartLine[]) => local.setItem(CART_KEY, JSON.stringify(lines));
  const inBrowser = () => (JSON.parse(local.getItem(CART_KEY) ?? "[]") as CartLine[]).map((l) => [l.variantId, l.quantity]);
  const shown = (store: ReturnType<typeof open>) => store.getState().lines.map((l) => [l.variantId, l.quantity]);

  async function signedIn(lines: AccountLine[]) {
    const fake = fakeApi(lines);
    const store = open(fake.api);
    store.connect("an");
    await settle();
    return { store, ...fake };
  }

  describe("as a guest", () => {
    it("is loading until it is known that nobody is signed in", () => {
      guestHas(line("A", 2));
      const store = open(fakeApi().api);
      expect(store.getState()).toMatchObject({ status: "loading", lines: [] });
      store.connect(null);
      expect(store.getState().status).toBe("ready");
      expect(shown(store)).toEqual([["A", 2]]);
    });

    it("keeps changes in the browser and never calls the account cart", async () => {
      const { api } = fakeApi();
      const store = open(api);
      store.connect(null);
      expect(await store.add(line("A"))).toBeNull();
      expect(await store.add(line("B", 3))).toBeNull();
      store.setQuantity("A", 5);
      store.remove("B");
      expect(shown(store)).toEqual([["A", 5]]);
      expect(inBrowser()).toEqual([["A", 5]]);
      for (const call of [api.load, api.add, api.setQuantity, api.remove, api.merge]) expect(call).not.toHaveBeenCalled();
    });

    it("follows changes made in another tab", () => {
      const store = open(fakeApi().api);
      store.connect(null);
      guestHas(line("A", 4));
      store.sync();
      expect(shown(store)).toEqual([["A", 4]]);
    });

    it("says so when the cart is full", async () => {
      guestHas(...Array.from({ length: 100 }, (_, i) => line(`V${i}`)));
      const store = open(fakeApi().api);
      store.connect(null);
      expect(await store.add(line("NEW"))).toContain("đầy");
      expect(await store.add(line("V1"))).toBeNull();
      expect(store.getState().lines).toHaveLength(100);
    });

    it("still works when the browser blocks storage", async () => {
      const store = createCartStore({ api: fakeApi().api, local: () => null, session: () => null });
      store.connect(null);
      await store.add(line("A"));
      await store.add(line("A"));
      expect(shown(store)).toEqual([["A", 2]]);
      expect(store.signedInElsewhere()).toBe(false);
    });

    it("still works when the browser's storage is full", async () => {
      const full = {
        getItem: () => null,
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      };
      const store = createCartStore({ api: fakeApi().api, local: () => full, session: () => full });
      store.connect(null);
      expect(await store.add(line("A"))).toBeNull();
      expect(shown(store)).toEqual([["A", 1]]);
    });

    it("takes over new prices without undoing a quantity changed meanwhile", async () => {
      guestHas(line("A"), line("B"));
      const { api } = fakeApi();
      api.quote.mockImplementation(async (lines) => ({ ok: true, lines: lines.map((l) => ({ variantId: l.variantId, unitPriceAmount: l.variantId === "A" ? 130 : 100 })) }));
      const store = open(api);
      store.connect(null);
      const refreshed = store.refresh();
      store.setQuantity("A", 7);
      expect(await refreshed).toEqual({ changed: [{ variantId: "A", from: 100, to: 130 }], unavailable: [] });
      expect(store.getState().lines[0]).toMatchObject({ quantity: 7, unitPriceAmount: 130 });
    });
  });

  describe("signing in and out", () => {
    it("moves the guest cart into the account and empties the browser copy", async () => {
      guestHas(line("A", 2));
      const { store, api } = await signedIn([line("OLD", 1)]);
      expect(api.merge).toHaveBeenCalledExactlyOnceWith([{ variantId: "A", quantity: 2 }]);
      expect(shown(store)).toEqual([["OLD", 1], ["A", 2]]);
      expect(inBrowser()).toEqual([]);
    });

    it("leaves what was already in the account out of the order being made", async () => {
      guestHas(line("A"));
      const { store } = await signedIn([line("OLD"), line("A")]);
      expect(store.getState().skipped).toEqual(["OLD"]);
    });

    it("chooses everything when there was no guest cart", async () => {
      const { store, api } = await signedIn([line("A"), line("B")]);
      expect(store.getState()).toMatchObject({ status: "ready", skipped: [] });
      expect(api.merge).not.toHaveBeenCalled();
    });

    it("keeps the guest cart in the browser when the account cannot be reached", async () => {
      guestHas(line("A", 2));
      const { api, server } = fakeApi();
      server.refuse = "Không kết nối được máy chủ";
      const store = open(api);
      store.connect("an");
      await settle();
      expect(store.getState().status).toBe("failed");
      expect(inBrowser()).toEqual([["A", 2]]);
    });

    it("forgets what one account skipped when another signs in", async () => {
      const { store } = await signedIn([line("A")]);
      store.skip(["A"]);
      store.connect("binh");
      await settle();
      expect(store.getState().skipped).toEqual([]);
    });

    it("keeps the choice when the server only later says whose cart it is", async () => {
      const store = open(fakeApi([line("A"), line("B")]).api);
      store.connect(UNKNOWN_USER);
      await settle();
      store.skip(["B"]);
      store.connect("an");
      await settle();
      expect(store.getState()).toMatchObject({ status: "ready", skipped: ["B"] });
    });

    it("keeps the choice when the server for a moment cannot say whose cart it is", async () => {
      const { store } = await signedIn([line("A"), line("B")]);
      store.skip(["B"]);
      store.connect(UNKNOWN_USER);
      await settle();
      store.connect("an");
      await settle();
      expect(store.getState()).toMatchObject({ status: "ready", skipped: ["B"] });
    });

    it("lets a tab opened as a guest notice that another tab signed in", async () => {
      const guestTab = open(fakeApi().api);
      guestTab.connect(null);
      expect(guestTab.signedInElsewhere()).toBe(false);
      const { store: signedInTab } = await signedIn([]);
      expect(guestTab.signedInElsewhere()).toBe(true);
      expect(signedInTab.signedInElsewhere()).toBe(false);
      signedInTab.connect(null);
      expect(guestTab.signedInElsewhere()).toBe(false);
    });

    it("never sends a waiting change with another account's session", async () => {
      const { store, api } = await signedIn([line("A"), line("B")]);
      store.setQuantity("A", 2);
      store.remove("B");
      store.connect("binh");
      await settle();
      expect(api.remove).not.toHaveBeenCalled();
    });

    it("shows an empty guest cart after signing out, even when an answer arrives late", async () => {
      const { store, api } = await signedIn([line("A")]);
      let answer!: (result: CartResult) => void;
      api.setQuantity.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
      store.setQuantity("A", 3);
      await settle();
      store.skip(["A"]);
      store.connect(null);
      answer({ ok: true, lines: [line("A", 3)] });
      await settle();
      expect(store.getState()).toEqual({ status: "ready", lines: [], skipped: [], error: null });
    });
  });

  describe("signed in", () => {
    it("reports an added line only once the server has it, with its reason when it refuses", async () => {
      const { store, server } = await signedIn([line("A")]);
      expect(await store.add(line("A", 2))).toBeNull();
      expect(shown(store)).toEqual([["A", 3]]);
      server.refuse = "Sản phẩm này hiện không còn bán";
      expect(await store.add(line("B"))).toBe("Sản phẩm này hiện không còn bán");
      expect(shown(store)).toEqual([["A", 3]]);
    });

    it("holds an add clicked before it is known who is signed in", async () => {
      const { api } = fakeApi();
      const store = open(api);
      const added = store.add(line("A"));
      await settle();
      store.connect("an");
      expect(await added).toBeNull();
      expect(shown(store)).toEqual([["A", 1]]);
      expect(inBrowser()).toEqual([]);
    });

    it("shows a new quantity at once and sends only the last of several quick changes", async () => {
      const { store, api, server } = await signedIn([line("A")]);
      for (const quantity of [2, 3, 4, 5]) store.setQuantity("A", quantity);
      expect(shown(store)).toEqual([["A", 5]]);
      await settle();
      expect(api.setQuantity.mock.calls).toEqual([["A", 5]]);
      expect(server.lines[0].quantity).toBe(5);
      expect(shown(store)).toEqual([["A", 5]]);
    });

    it("sends a quantity changed while the one before it is still on its way", async () => {
      const { store, api, server } = await signedIn([line("A")]);
      let answer!: () => void;
      api.setQuantity.mockImplementationOnce(() => new Promise((resolve) => (answer = () => resolve({ ok: true, lines: [line("A", 2)] }))));
      store.setQuantity("A", 2);
      await settle();
      store.setQuantity("A", 6);
      answer();
      await settle();
      expect(server.lines[0].quantity).toBe(6);
      expect(shown(store)).toEqual([["A", 6]]);
    });

    it("goes back to what the server has when a change fails, and says why", async () => {
      const { store, api } = await signedIn([line("A", 2)]);
      api.setQuantity.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      store.setQuantity("A", 9);
      await settle();
      expect(shown(store)).toEqual([["A", 2]]);
      expect(store.getState().error).toContain("Không kết nối được máy chủ");
      store.setQuantity("A", 3);
      await settle();
      expect(store.getState()).toMatchObject({ error: null, lines: [{ quantity: 3 }] });
    });

    it("drops a line that another device already removed", async () => {
      const { store, api, server } = await signedIn([line("A"), line("B")]);
      server.lines = [line("B")];
      api.setQuantity.mockResolvedValueOnce({ ok: false, error: "Sản phẩm này không có trong giỏ hàng" });
      store.setQuantity("A", 2);
      await settle();
      expect(shown(store)).toEqual([["B", 1]]);
    });

    it("does not bring a removed line back while an earlier answer is still arriving", async () => {
      const { store } = await signedIn([line("A"), line("B")]);
      const seen: string[] = [];
      store.subscribe(() => seen.push(shown(store).join()));
      store.setQuantity("B", 2);
      store.remove("A");
      await settle();
      expect(shown(store)).toEqual([["B", 2]]);
      expect(seen.slice(1).some((lines) => lines.includes("A"))).toBe(false);
    });

    it("reports prices that changed since a line was added, and lines no longer sold", async () => {
      const { store } = await signedIn([line("A", 1, { unitPriceAmount: 130 }), line("B", 1, { available: false, unitPriceAmount: 90 }), line("C")]);
      expect(await store.refresh()).toEqual({ changed: [{ variantId: "A", from: 100, to: 130 }], unavailable: ["B"] });
    });

    it("picks up what other tabs and devices did, and stays put when that fails", async () => {
      const { store, server } = await signedIn([line("A")]);
      server.lines = [line("A"), line("B")];
      store.sync();
      await settle();
      expect(shown(store)).toEqual([["A", 1], ["B", 1]]);
      server.refuse = "down";
      store.sync();
      await settle();
      expect(store.getState()).toMatchObject({ status: "ready", error: null });
      expect(store.getState().lines).toHaveLength(2);
    });
  });

  describe("choosing what to order", () => {
    it("remembers the choice for this tab, also after a reload", async () => {
      const { store, api } = await signedIn([line("A"), line("B"), line("C")]);
      store.chooseOnly("B");
      expect(store.getState().skipped).toEqual(["A", "C"]);
      const reloaded = open(api);
      reloaded.connect("an");
      await settle();
      expect(reloaded.getState().skipped).toEqual(["A", "C"]);
    });

    it("chooses a line again when it is added again", async () => {
      const { store } = await signedIn([line("A"), line("B")]);
      store.skip(["A", "B"]);
      await store.add(line("A"));
      expect(store.getState().skipped).toEqual(["B"]);
    });

    it("drops the ordered lines and starts choosing afresh", async () => {
      const { store } = await signedIn([line("A"), line("B")]);
      store.chooseOnly("A");
      store.ordered(["A"]);
      expect(shown(store)).toEqual([["B", 1]]);
      expect(store.getState().skipped).toEqual([]);
    });

    it("takes ordered lines out of the browser too when the cart is still a guest's", () => {
      guestHas(line("A"), line("B"));
      const store = open(fakeApi().api);
      store.connect(null);
      store.ordered(["A"]);
      expect(inBrowser()).toEqual([["B", 1]]);
    });
  });
});
