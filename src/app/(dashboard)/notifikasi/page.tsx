import { Suspense } from "react";
import type { Metadata } from "next";
import { NotificationsView } from "@/components/notifications/NotificationsView";
import { Skeleton } from "@/components/ui/misc";

export const metadata: Metadata = {
  title: "Notifikasi & Alarm Harga",
};

export default function NotificationsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-5">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <NotificationsView />
    </Suspense>
  );
}
