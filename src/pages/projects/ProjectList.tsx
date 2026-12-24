// Your projects, and a form to start one.
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FolderKanban, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Page, PageTip } from "@/components/layout/Page";
import { EmptyState } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ProjectsService, errorText, fmtTime, isMissing, type Project } from "@/services/ProjectsService";

export default function ProjectList() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    ProjectsService.list()
      .then(setProjects)
      .catch((e) => {
        if (isMissing(e)) setMissing(true);
        else setError(errorText(e, "Couldn't load your projects"));
        setProjects([]);
      });
  }, []);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const p = await ProjectsService.create({ name: name.trim(), description: description.trim() || undefined });
      toast.success("Project created");
      navigate(`/app/projects/${p.id}`);
    } catch (err) {
      toast.error(errorText(err, "Couldn't create the project"));
    } finally {
      setCreating(false);
    }
  };

  const form = (
    <form onSubmit={create} className="glass space-y-3 rounded-lg p-4" aria-label="New project">
      <h2 className="text-[13px] font-semibold">New project</h2>
      <label className="block text-[12px] text-muted-foreground">
        Name
        <Input className="mt-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Acme Payments" maxLength={80} required autoFocus />
      </label>
      <label className="block text-[12px] text-muted-foreground">
        Description (optional)
        <Textarea className="mt-1 min-h-[64px]" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} placeholder="What the project does, in a sentence" />
      </label>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={creating || !name.trim()}>
          {creating && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Create project
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
      </div>
    </form>
  );

  return (
    <Page title="Projects" subtitle="Contracts, assets and your own data, together">
      <PageTip id="projects-intro" title="A project groups what you want to prove">
        Add a contract or asset, then your own API, database or app events. Reports line the two up.
      </PageTip>

      {missing ? (
        <EmptyState icon={FolderKanban} title="Projects aren't available on this server yet" body="The server you're connected to doesn't offer projects. Try again after it is updated." />
      ) : error ? (
        <div role="alert" className="glass rounded-lg p-4 text-[13px]">
          <p className="font-medium">Couldn't load your projects</p>
          <p className="text-[12px] text-muted-foreground">{error}</p>
        </div>
      ) : projects === null ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded bg-foreground/[0.05]" />)}
        </div>
      ) : projects.length === 0 && !showForm ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          body="A project groups a contract or asset with your own data sources, so its reports can line on-chain figures up with yours."
          action={<Button onClick={() => setShowForm(true)}>New project</Button>}
        />
      ) : (
        <div className="space-y-3">
          {showForm ? form : (
            <div className="flex justify-end">
              <Button size="sm" onClick={() => setShowForm(true)}>New project</Button>
            </div>
          )}
          {projects.length > 0 && (
            <div className="glass overflow-x-auto rounded-lg">
              <table className="w-full min-w-[520px] text-[13px]">
                <thead>
                  <tr className="border-b border-border text-left text-[11px] text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Project</th>
                    <th className="px-4 py-2 text-right font-medium">Sources</th>
                    <th className="px-4 py-2 text-right font-medium">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((p) => (
                    <tr key={p.id} className="border-b border-border/60 last:border-0 hover:bg-foreground/[0.04]">
                      <td className="px-4 py-2.5">
                        <Link to={`/app/projects/${p.id}`} className="font-medium hover:underline">{p.name}</Link>
                        {p.description && <span className="block truncate text-[12px] text-muted-foreground">{p.description}</span>}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">{p.source_count ?? "–"}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">{fmtTime(p.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Page>
  );
}
