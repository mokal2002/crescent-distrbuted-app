"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

const DYNAMIC_MARKETPLACE_PATHS = [
  "/",
  "/services",
  "/categories",
  "/providers",
  "/offers",
] as const;

export default function AdminCachePage() {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<string[]>([]);

  function refreshView() {
    setRunning(true);
    try {
      router.refresh();
      setLastRefreshed([...DYNAMIC_MARKETPLACE_PATHS]);
      toast.success("Refreshed current view; public pages render dynamically from NestJS");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Cache System"
        description="Public marketplace pages render dynamically from NestJS on every request; refresh the current view below."
        breadcrumbs={[{ label: "Website & System" }, { label: "Cache System" }]}
      />
      <Card className="rounded-2xl border-border/80 shadow-xs max-w-xl">
        <CardHeader><CardTitle className="text-base">Dynamic Render Status</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Homepage, Services, Categories, Providers, and Offers fetch fresh data from NestJS with dynamic rendering (`no-store`), so admin mutations are visible immediately without server-side cache invalidation.
          </p>
          <Button onClick={refreshView} disabled={running} className="gap-2">
            <RefreshCw className={`h-4 w-4 ${running ? "animate-spin" : ""}`} />
            {running ? "Refreshing..." : "Refresh Current View"}
          </Button>
          {lastRefreshed.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-2">
              {lastRefreshed.map((p) => <Badge key={p} variant="secondary">{p}</Badge>)}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
