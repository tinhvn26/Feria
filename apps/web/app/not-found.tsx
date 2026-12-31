import Link from "next/link";
import { Logo } from "@/app/_components/logo";
import { NotFoundPanel } from "@/shared/ui/not-found-panel";

export default function NotFound() {
  return (
    <>
      <header className="bg-brand text-white">
        <Link href="/" className="mx-auto block max-w-6xl px-4 py-4">
          <Logo className="h-7 w-auto" />
        </Link>
      </header>
      <main className="flex-1">
        <NotFoundPanel title="Không tìm thấy trang" message="Đường dẫn không tồn tại hoặc đã bị gỡ." />
      </main>
    </>
  );
}
