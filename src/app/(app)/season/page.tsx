import type { Metadata } from "next";
import { SeasonView } from "@/components/progress/season-view";

export const metadata: Metadata = { title: "Season" };

export default function Page() {
  return <SeasonView />;
}
