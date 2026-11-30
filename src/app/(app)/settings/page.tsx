import type { Metadata } from "next";
import { SettingsScreen } from "@/components/settings-screen";

export const metadata: Metadata = { title: "Playbook" };

export default function SettingsPage() {
  return <SettingsScreen />;
}
