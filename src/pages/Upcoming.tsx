// A page whose feature is still being built. Says so plainly instead of
// showing invented figures.
import { Link } from "react-router-dom";
import { Hammer } from "lucide-react";
import { Page } from "@/components/layout/Page";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/brand";

export default function Upcoming({ title, subtitle, body }: { title: string; subtitle?: string; body: string }) {
  return (
    <Page title={title} subtitle={subtitle}>
      <EmptyState
        icon={Hammer}
        title={`${title} is being built`}
        body={body}
        action={
          <Button asChild variant="outline">
            <Link to="/app">Back to Overview</Link>
          </Button>
        }
      />
    </Page>
  );
}
