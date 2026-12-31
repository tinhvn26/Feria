import { NotFoundPanel } from "@/shared/ui/not-found-panel";

export default function AdminNotFound() {
  return <NotFoundPanel title="Không tìm thấy" message="Mục này không tồn tại hoặc đã bị xoá." href="/admin" label="Về trang tổng quan" />;
}
