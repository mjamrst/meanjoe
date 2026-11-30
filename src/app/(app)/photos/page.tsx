import type { Metadata } from "next";
import { PhotosView } from "@/components/photos/photos-view";

export const metadata: Metadata = { title: "Film room" };

export default function Page() {
  return <PhotosView />;
}
