// Edit a project's details, or delete it with everything in it.
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ProjectsService, errorText, type Project } from "@/services/ProjectsService";

export default function SettingsTab({ project, onSaved }: { project: Project; onSaved: (p: Project) => void }) {
  const navigate = useNavigate();
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [logo, setLogo] = useState(project.logo_url ?? "");
  const [repo, setRepo] = useState(project.github_repo ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const p = await ProjectsService.update(project.id, {
        name: name.trim(),
        description: description.trim() || null,
        logo_url: logo.trim() || null,
        github_repo: repo.trim() || null,
      });
      onSaved(p);
      toast.success("Project saved");
    } catch (err) {
      toast.error(errorText(err, "Couldn't save the project"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await ProjectsService.remove(project.id);
      toast.success("Project deleted");
      navigate("/app/projects");
    } catch (err) {
      toast.error(errorText(err, "Couldn't delete the project"));
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={save} className="glass space-y-3 rounded-lg p-4" aria-label="Project details">
        <h2 className="text-[13px] font-semibold">Details</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-[12px] text-muted-foreground">
            Name
            <Input className="mt-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
          </label>
          <label className="block text-[12px] text-muted-foreground">
            GitHub repository (optional)
            <Input className="mt-1" value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="owner/name" />
          </label>
          <label className="block text-[12px] text-muted-foreground sm:col-span-2">
            Description
            <Textarea className="mt-1 min-h-[64px]" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
          </label>
          <label className="block text-[12px] text-muted-foreground sm:col-span-2">
            Logo URL (optional)
            <Input className="mt-1" value={logo} onChange={(e) => setLogo(e.target.value)} type="url" placeholder="https://…" />
          </label>
        </div>
        <Button type="submit" size="sm" disabled={saving || !name.trim()}>
          {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Save changes
        </Button>
      </form>

      <section aria-label="Delete project" className="space-y-3 rounded-lg border border-sys-red/40 p-4">
        <h2 className="text-[13px] font-semibold">Delete this project</h2>
        <p className="text-[12px] text-muted-foreground">
          Removes the project, every source and its data, its events, recipes and API keys. Keys stop working at once. This can't be undone.
        </p>
        <label className="block max-w-sm text-[12px] text-muted-foreground">
          Type <span className="font-medium text-foreground">{project.name}</span> to confirm
          <Input className="mt-1" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} aria-label="Project name to confirm" />
        </label>
        <Button size="sm" className="bg-sys-red text-white hover:bg-sys-red/90" disabled={confirmName !== project.name || deleting} onClick={remove}>
          {deleting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}Delete project and data
        </Button>
      </section>
    </div>
  );
}
