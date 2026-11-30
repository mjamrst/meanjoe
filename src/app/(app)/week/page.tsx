import type { Metadata } from "next";
import { WeekView } from "@/components/progress/week-view";

export const metadata: Metadata = { title: "Week" };

export default function Page() {
  return <WeekView />;
}
