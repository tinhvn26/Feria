import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { PRODUCT_STATUSES } from "@feria/contracts";
import { attributeLabel } from "@/features/catalog/attributes";
import { flattenCategories, getBrands, getCategoryTree } from "@/features/catalog/api";
import { LineImage } from "@/features/orders/components/order-parts";
import { ProductBadge } from "@/features/seller/components/product-badge";
import { PRODUCT_STATUS_LABEL, priceText, productBadge } from "@/features/seller/products";
import { formatDateTime } from "@/shared/lib/date";
import { formatVnd } from "@/shared/lib/money";
import { UUID } from "@/shared/lib/uuid";
import { Pagination } from "@/shared/ui/pagination";
import { buttonClass } from "@/shared/ui/ui";
import { getAdminProduct, listProducts, productHistory, shopNames } from "../api";
import { fieldClass, listQuery, pageHref } from "../people";
import { auditLabel } from "../products";
import { adminErrorMessage } from "../reviews";
import { ProductSteps } from "./product-steps";

const PAGE_SIZE = 20;
const plain = { open: null, lastReview: null };
const box = "rounded border border-zinc-200 bg-white";

export async function ProductTable({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const { q, value: status, page } = listQuery(raw, "status", PRODUCT_STATUSES);
  const shopId = typeof raw.shopId === "string" && UUID.test(raw.shopId) ? raw.shopId : undefined;
  const result = await listProducts({ q, status, shopId, page, limit: PAGE_SIZE });
  const name = await shopNames([...(result.ok ? result.data.items.map((product) => product.shopId) : []), shopId ?? null]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-lg font-semibold text-zinc-900">Sản phẩm{shopId && ` · ${name(shopId)}`}</h1>
        {shopId && (
          <Link href="/admin/products" className="text-sm text-brand hover:underline">
            Xem sản phẩm của mọi shop
          </Link>
        )}
      </div>
      <form action="/admin/products" className={`flex flex-wrap gap-2 p-3 ${box}`}>
        {shopId && <input type="hidden" name="shopId" value={shopId} />}
        <input name="search" defaultValue={q} placeholder="Tên sản phẩm" aria-label="Tìm theo tên sản phẩm" className={`${fieldClass} min-w-48 flex-1`} />
        <select name="status" defaultValue={status ?? ""} aria-label="Trạng thái" className={fieldClass}>
          <option value="">Mọi trạng thái</option>
          {PRODUCT_STATUSES.map((item) => (
            <option key={item} value={item}>
              {PRODUCT_STATUS_LABEL[item]}
            </option>
          ))}
        </select>
        <button type="submit" className={buttonClass("outline", "min-h-10")}>
          Lọc
        </button>
      </form>

      {!result.ok ? (
        <p role="alert" className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {adminErrorMessage(result)}
        </p>
      ) : result.data.items.length === 0 ? (
        <p className={`px-4 py-10 text-center text-sm text-zinc-600 ${box}`}>Không có sản phẩm nào khớp.</p>
      ) : (
        <>
          <p className="text-sm text-zinc-500">{result.data.total} sản phẩm</p>
          <ul className={`divide-y divide-zinc-100 ${box}`}>
            {result.data.items.map((product) => {
              const cover = product.images[0];
              return (
                <li key={product.id}>
                  <Link href={`/admin/products/${product.id}`} className="flex items-start gap-3 px-3 py-3 text-sm hover:bg-zinc-50">
                    <LineImage url={cover ? (cover.thumbnailUrl ?? cover.url) : null} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-zinc-900">{product.name}</span>
                      <span className="block text-zinc-600 tabular-nums">{priceText(product)}</span>
                      <span className="block truncate text-xs text-zinc-500">
                        {name(product.shopId)} · sửa {formatDateTime(product.updatedAt)}
                      </span>
                    </span>
                    <ProductBadge badge={productBadge(product.status, plain)} />
                  </Link>
                </li>
              );
            })}
          </ul>
          <Pagination page={page} pages={result.data.pages} href={(n) => pageHref("/admin/products", { search: q, status, shopId }, n)} />
        </>
      )}
    </div>
  );
}

export async function ProductDetail({ id }: { id: string }) {
  const product = UUID.test(id) ? await getAdminProduct(id) : null;
  if (!product) notFound();
  const [name, tree, brands, history] = await Promise.all([shopNames([product.shopId]), getCategoryTree(), getBrands(), productHistory(id)]);
  const category = flattenCategories(tree).find((item) => item.id === product.categoryId)?.name ?? "Danh mục đã xoá";
  const brand = brands.find((item) => item.id === product.brandId)?.name;

  return (
    <div className="space-y-3">
      <Link href="/admin/products" className="block w-fit text-sm text-brand hover:underline">
        ← Sản phẩm
      </Link>

      <section className={`space-y-4 p-4 sm:p-5 ${box}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-zinc-900">{product.name}</h1>
            <p className="text-sm text-zinc-600">
              {product.shopId ? (
                <Link href={`/admin/products?shopId=${product.shopId}`} className="text-brand hover:underline">
                  {name(product.shopId)}
                </Link>
              ) : (
                name(null)
              )}{" "}
              · {category}
              {brand && ` · ${brand}`}
            </p>
            <p className="text-xs text-zinc-500">
              Tạo {formatDateTime(product.createdAt)} · sửa {formatDateTime(product.updatedAt)}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {product.status === "PUBLISHED" && (
              <Link href={`/products/${product.slug}`} className="inline-flex items-center gap-1 text-sm text-brand hover:underline">
                Xem trên sàn
                <ExternalLink aria-hidden className="size-4" strokeWidth={1.75} />
              </Link>
            )}
            <ProductBadge badge={productBadge(product.status, plain)} />
          </div>
        </div>

        {product.images.length > 0 ? (
          <ul className="flex gap-2 overflow-x-auto">
            {product.images.map((image, index) => (
              <li key={`${image.url}-${index}`} className="relative size-24 shrink-0 overflow-hidden rounded border border-zinc-200 bg-zinc-50">
                <Image src={image.thumbnailUrl ?? image.url} alt={`Ảnh ${index + 1} của ${product.name}`} fill sizes="96px" className="object-cover" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-amber-800">Sản phẩm không có ảnh.</p>
        )}

        <details className="text-sm">
          <summary className="cursor-pointer text-brand">Xem mô tả</summary>
          <p className="mt-2 whitespace-pre-line text-zinc-700">{product.description || "Không có mô tả."}</p>
        </details>

        <div className="border-t border-zinc-100 pt-4">
          <ProductSteps id={product.id} name={product.name} version={product.version} status={product.status} />
        </div>
      </section>

      <section aria-labelledby="variants-heading" className={box}>
        <h2 id="variants-heading" className="border-b border-zinc-100 px-4 py-3 font-semibold text-zinc-900">
          {product.variants.length} phân loại
        </h2>
        <ul className="divide-y divide-zinc-100 text-sm">
          {product.variants.map((variant) => (
            <li key={variant.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
              <span className="min-w-0 flex-1 basis-48">
                <span className="block text-zinc-900">{variant.name}</span>
                <span className="block text-xs text-zinc-500">
                  {variant.sku}
                  {Object.entries(variant.attributes).map(([key, value]) => ` · ${attributeLabel(key)}: ${value}`)}
                </span>
              </span>
              <span className="tabular-nums">{formatVnd(variant.priceAmount)}</span>
              <span className={variant.isActive ? "text-green-700" : "text-zinc-500"}>{variant.isActive ? "Đang bật" : "Đã tắt"}</span>
              {product.shopId && (
                <Link href={`/admin/inventory/${variant.id}?shop=${product.shopId}`} className="text-brand hover:underline">
                  Lịch sử kho
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="history-heading" className={box}>
        <h2 id="history-heading" className="border-b border-zinc-100 px-4 py-3 font-semibold text-zinc-900">
          Lịch sử thay đổi
        </h2>
        {!history.ok ? (
          <p role="alert" className="px-4 py-3 text-sm text-red-800">
            {adminErrorMessage(history)}
          </p>
        ) : history.data.length === 0 ? (
          <p className="px-4 py-3 text-sm text-zinc-600">Chưa có thay đổi nào được ghi lại.</p>
        ) : (
          <ul className="divide-y divide-zinc-100 text-sm">
            {history.data.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-4 py-2.5">
                <span className="w-32 shrink-0 text-zinc-500 tabular-nums">{formatDateTime(entry.createdAt)}</span>
                <span className="font-medium text-zinc-900">{auditLabel(entry.action)}</span>
                <span className="text-zinc-600">{entry.actor}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
