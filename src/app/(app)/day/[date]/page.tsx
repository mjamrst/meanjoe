"use client";
import { useParams } from "next/navigation";
import { DayScreen } from "@/components/day/day-screen";
import { isValidDate } from "@/lib/dates";
import { ErrorState } from "@/components/ui";

export default function DayPage() {
  const { date } = useParams<{ date: string }>();
  if (!isValidDate(date)) return <div className="pt-6"><ErrorState title="Wrong field." message="That isn't a valid date." /></div>;
  return <DayScreen key={date} date={date} />;
}
