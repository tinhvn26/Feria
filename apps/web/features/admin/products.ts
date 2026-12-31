import type { ProductStatus } from "@feria/contracts";

export const PRODUCT_STEPS = {
  publish: { label: "Đưa lên sàn", done: "Sản phẩm đang bán trên sàn.", question: "sẽ bán trên sàn ngay, không qua bước duyệt. Tiếp tục?" },
  unpublish: { label: "Gỡ khỏi sàn", done: "Đã gỡ khỏi sàn.", question: "sẽ rời khỏi sàn và trở về bản nháp. Người bán phải gửi duyệt lại mới bán tiếp được. Tiếp tục?" },
  archive: { label: "Lưu trữ", done: "Đã lưu trữ.", question: "sẽ ngừng bán và được cất vào mục Lưu trữ. Tiếp tục?" },
  restore: { label: "Khôi phục về nháp", done: "Đã khôi phục về bản nháp.", question: undefined },
} as const;

export type ProductStep = keyof typeof PRODUCT_STEPS;

export const isProductStep = (value: string): value is ProductStep => Object.hasOwn(PRODUCT_STEPS, value);

export function productSteps(status: ProductStatus): ProductStep[] {
  if (status === "ARCHIVED") return ["restore"];
  return [status === "PUBLISHED" ? "unpublish" : "publish", "archive"];
}

const AUDIT_LABEL: Record<string, string> = {
  CREATE_PRODUCT: "Tạo sản phẩm",
  UPDATE_PRODUCT: "Sửa sản phẩm",
  ADD_VARIANT: "Thêm phân loại",
  UPDATE_VARIANT: "Sửa phân loại",
  PUBLISH_PRODUCT: "Đưa lên sàn",
  UNPUBLISH_PRODUCT: "Gỡ khỏi sàn",
  ARCHIVE_PRODUCT: "Lưu trữ",
  RESTORE_PRODUCT: "Khôi phục về nháp",
  APPROVE_PRODUCT: "Duyệt và đưa lên sàn",
  SELLER_CREATE_PRODUCT: "Người bán tạo sản phẩm",
  SELLER_EDIT_PRODUCT: "Người bán sửa",
  SELLER_UNPUBLISH_PRODUCT: "Người bán ngừng bán",
  SELLER_ARCHIVE_PRODUCT: "Người bán lưu trữ",
  SELLER_RESTORE_PRODUCT: "Người bán khôi phục",
};

export const auditLabel = (action: string) => AUDIT_LABEL[action] ?? action;
