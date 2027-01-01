import type { OrderStatus } from "@feria/contracts";
import { errorMessage, type ApiFailure } from "@/shared/api/errors";
import { formatVnd } from "@/shared/lib/money";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  SHIPPED: "Đang giao",
  DELIVERED: "Đã giao",
  CANCELLED: "Đã huỷ",
  RETURNED: "Bị trả về",
};

export const CANCELLED_BY_LABEL: Record<string, string> = {
  BUYER: "Người mua",
  SELLER: "Người bán",
  ADMIN: "Quản trị viên",
  SYSTEM: "Hệ thống",
};

export const shippingText = (amount: number) => (amount === 0 ? "Miễn phí" : formatVnd(amount));

const codeMessages: Record<string, string> = {
  ORDER_PRICE_CHANGED: "Giá vừa thay đổi. Kiểm tra lại giỏ rồi đặt lại.",
  ORDER_OUT_OF_STOCK: "Một số sản phẩm không đủ hàng.",
  ORDER_ITEM_UNAVAILABLE: "Một số sản phẩm đã ngừng bán.",
  ORDER_STATE_CONFLICT: "Đơn đã đổi trạng thái, không thể thực hiện thao tác này.",
  ORDER_VERSION_CONFLICT: "Đơn vừa được cập nhật ở nơi khác. Tải lại trang rồi thử lại.",
  // Same key, different content: the first attempt was recorded, so the order exists.
  ORDER_IDEMPOTENCY_CONFLICT: "Đơn hàng này đã được đặt trước đó. Kiểm tra trong Đơn mua trước khi đặt lại.",
  ORDER_NOT_FOUND: "Không tìm thấy đơn hàng.",
  ORDER_ALREADY_REVIEWED: "Bạn đã đánh giá sản phẩm này rồi.",
};

export function orderErrorMessage(failure: ApiFailure): string {
  return (failure.code && codeMessages[failure.code]) || errorMessage(failure);
}
