import type { Metadata } from "next";
import { DayScreen } from "@/components/day/day-screen";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return <DayScreen />;
}
