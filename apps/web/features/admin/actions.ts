"use server";

import { refresh, updateTag } from "next/cache";
import { api } from "@/shared/api/client";
import { field, type FormState } from "@/shared/lib/form-state";
import { isProductStep, PRODUCT_STEPS } from "./products";
import { adminErrorMessage } from "./reviews";
import { UUID } from "@/shared/lib/uuid";

/** Approves or rejects a proposal. A rejection needs a note: it is what the seller reads to fix the product. */
export async function decideReview(_state: FormState, form: FormData): Promise<FormState> {
  const reviewId = field(form, "reviewId");
  const version = Number(field(form, "version"));
  const decision = field(form, "decision");
  const note = field(form, "note").trim();
  if (!UUID.test(reviewId) || !Number.isInteger(version) || version < 0 || (decision !== "approve" && decision !== "reject"))
    return { error: "Yêu cầu không hợp lệ. Tải lại trang rồi thử lại." };
  if (note.length > 1000) return { error: "Ghi chú tối đa 1000 ký tự.", values: { note } };
  if (decision === "reject" && !note) return { error: "Hãy ghi lý do từ chối để người bán biết cần sửa gì.", values: { note } };

  const result = await api(`/admin/catalog/reviews/${reviewId}/${decision}`, { method: "POST", body: { version, ...(note && { note }) } });
  if (!result.ok) return { error: adminErrorMessage(result), values: { note } };
  if (decision === "approve") updateTag("catalog"); // the product goes on sale or changes on the public pages
  refresh();
  return { success: decision === "approve" ? "Đã duyệt. Sản phẩm đã cập nhật trên sàn." : "Đã từ chối. Người bán sẽ thấy lý do." };
}

/** Takes a product off the site, archives it, or brings it back. */
export async function changeProduct(_state: FormState, form: FormData): Promise<FormState> {
  const productId = field(form, "productId");
  const version = Number(field(form, "version"));
  const step = field(form, "step");
  if (!UUID.test(productId) || !Number.isInteger(version) || version < 0 || !isProductStep(step))
    return { error: "Yêu cầu không hợp lệ. Tải lại trang rồi thử lại." };
  const result = await api(`/admin/catalog/products/${productId}/${step}`, { method: "POST", body: { version } });
  if (!result.ok) return { error: adminErrorMessage(result) };
  updateTag("catalog");
  refresh();
  return { success: PRODUCT_STEPS[step].done };
}

const ROLES = ["CUSTOMER", "EMPLOYER", "ADMIN"];

/** Locks or unlocks an account, or changes its role. Both end the person's current sessions (docs/backend/identity.md). */
export async function changeUser(_state: FormState, form: FormData): Promise<FormState> {
  const userId = field(form, "userId");
  const status = field(form, "status");
  const role = field(form, "role");
  if (!UUID.test(userId) || (status && status !== "ACTIVE" && status !== "LOCKED") || (role && !ROLES.includes(role)) || (!status && !role))
    return { error: "Yêu cầu không hợp lệ. Tải lại trang rồi thử lại." };

  const result = status
    ? await api(`/admin/users/${userId}/status`, { method: "PATCH", body: { status } })
    : await api(`/admin/users/${userId}/role`, { method: "PATCH", body: { role } });
  if (!result.ok) return { error: adminErrorMessage(result) };
  refresh();
  return { success: status ? (status === "LOCKED" ? "Đã khoá tài khoản." : "Đã mở khoá tài khoản.") : "Đã đổi vai trò." };
}

export async function deleteUser(_state: FormState, form: FormData): Promise<FormState> {
  const userId = field(form, "userId");
  if (!UUID.test(userId)) return { error: "Yêu cầu không hợp lệ. Tải lại trang rồi thử lại." };
  const result = await api(`/admin/users/${userId}`, { method: "DELETE" });
  if (!result.ok) return { error: adminErrorMessage(result) };
  refresh();
  return { success: "Đã xoá tài khoản." };
}

/** Suspends or reactivates a shop; its products leave or return to the public pages at once. */
export async function setShopStatus(_state: FormState, form: FormData): Promise<FormState> {
  const shopId = field(form, "shopId");
  const version = Number(field(form, "version"));
  const status = field(form, "status");
  if (!UUID.test(shopId) || !Number.isInteger(version) || version < 0 || (status !== "ACTIVE" && status !== "SUSPENDED"))
    return { error: "Yêu cầu không hợp lệ. Tải lại trang rồi thử lại." };
  const result = await api(`/admin/shops/${shopId}/status`, { method: "PATCH", body: { version, status } });
  if (!result.ok) return { error: adminErrorMessage(result) };
  updateTag("catalog");
  refresh();
  return { success: status === "SUSPENDED" ? "Đã tạm khoá shop." : "Đã mở lại shop." };
}

/** Records that a shop paid its commission for an ended month. There is no way back. */
export async function collectCommission(_state: FormState, form: FormData): Promise<FormState> {
  const shopId = field(form, "shopId");
  const month = field(form, "month");
  if (!UUID.test(shopId) || !/^\d{4}-\d{2}$/.test(month)) return { error: "Yêu cầu không hợp lệ. Tải lại trang rồi thử lại." };
  const result = await api(`/admin/commission/${shopId}/${month}/collect`, { method: "POST" });
  if (!result.ok) return { error: adminErrorMessage(result) };
  refresh();
  return { success: "Đã ghi nhận." };
}
