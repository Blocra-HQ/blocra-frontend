// One project: Sources, API keys, Metrics and Settings tabs.
import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Page } from "@/components/layout/Page";
import { EmptyState } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { ProjectsService, errorText, type Project } from "@/services/ProjectsService";
import { ApiError } from "@/lib/api";
import SourcesTab from "./SourcesTab";
import KeysTab from "./KeysTab";
import MetricsTab from "./MetricsTab";
import SettingsTab from "./SettingsTab";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "sources", label: "Sources" },
  { id: "keys", label: "API keys" },
  { id: "metrics", label: "Metrics" },
  { id: "settings", label: "Settings" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default function ProjectDetail() {
  const { id } = useParams();
  const projectId = Number(id);
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.id === params.get("tab"))?.id ?? "sources") as TabId;
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState<{ text: string; notFound: boolean } | null>(null);

  const load = useCallback(() => {
    if (!Number.isFinite(projectId)) {
      setError({ text: "Not a project id.", notFound: true });
      return;
    }
    ProjectsService.get(projectId)
      .then((p) => {
        setProject(p);
        setError(null);
      })
      .catch((e) => setError({ text: errorText(e, "Couldn't load the project"), notFound: e instanceof ApiError && e.status === 404 }));
  }, [projectId]);

  useEffect(load, [load]);

  if (error) {
    return (
      <Page title="Project">
        <EmptyState
          title={error.notFound ? "Project not found" : "Couldn't load the project"}
          body={error.notFound ? "It doesn't exist, or it belongs to another account." : error.text}
          action={<Button asChild variant="outline"><Link to="/app/projects">All projects</Link></Button>}
        />
      </Page>
    );
  }

  return (
    <Page title={project?.name ?? "Project"} subtitle={project?.description ?? undefined}>
      <nav aria-label="Project sections" className="-mt-1 flex gap-1 overflow-x-auto border-b border-border no-scrollbar">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setParams(t.id === "sources" ? {} : { tab: t.id }, { replace: true })}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-[13px] transition-colors",
              tab === t.id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
        <Link to="/app/projects" className="ml-auto hidden self-center whitespace-nowrap px-2 text-[12px] text-muted-foreground hover:text-foreground sm:block">
          All projects
        </Link>
      </nav>

      {!project ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded bg-foreground/[0.05]" />)}
        </div>
      ) : tab === "sources" ? (
        <SourcesTab project={project} />
      ) : tab === "keys" ? (
        <KeysTab project={project} />
      ) : tab === "metrics" ? (
        <MetricsTab project={project} />
      ) : (
        <SettingsTab project={project} onSaved={setProject} />
      )}
    </Page>
  );
}
