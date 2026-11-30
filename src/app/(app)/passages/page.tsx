import type { Metadata } from "next";
import { PassagesView } from "@/components/passages/passages-view";

export const metadata: Metadata = { title: "Passages" };

export default function Page() {
  return <PassagesView />;
}
