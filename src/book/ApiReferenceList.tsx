// The API reference in the Book, generated from the backend's OpenAPI spec
// (src/book/generated/api.json, written by `npm run gen:book-api`).
import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import api from "./generated/api.json";
import { cn } from "@/lib/utils";
import { Inline } from "./markdown";

const METHOD: Record<string, string> = {
  GET: "bg-sys-blue/10 text-sys-blue",
  POST: "bg-sys-green/10 text-sys-green",
  PATCH: "bg-sys-orange/10 text-sys-orange",
  PUT: "bg-sys-orange/10 text-sys-orange",
  DELETE: "bg-sys-red/10 text-sys-red",
};

export function ApiReferenceList() {
  const tags = Object.keys(api.tags) as (keyof typeof api.tags)[];
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        {api.endpoints.length} documented endpoints in {api.title} {api.version}, generated from{" "}
        <code className="font-mono">/api/openapi.json</code>. Try them on the <Link to="/book/api" className="text-link underline underline-offset-2">API page</Link>.
      </p>
      {tags.map((tag) => {
        const eps = api.endpoints.filter((e) => e.tag === tag);
        if (eps.length === 0) return null;
        return (
          <section key={tag} className="space-y-2">
            <h3 className="text-base font-semibold text-foreground">
              <span className="capitalize">{tag}</span> <span className="font-normal text-muted-foreground">· {api.tags[tag]}</span>
            </h3>
            <ul className="divide-y divide-foreground/[0.06] rounded-xl border border-foreground/[0.08]">
              {eps.map((e) => (
                <li key={e.method + e.path} className="space-y-1 px-3 py-2">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className={cn("rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold", METHOD[e.method])}>{e.method}</span>
                    <code className="break-all font-mono text-[13px] text-foreground">{e.path}</code>
                    {e.auth && <Lock className="h-3.5 w-3.5 text-muted-foreground" aria-label="Needs sign-in" />}
                  </p>
                  {e.summary && <p className="text-sm text-muted-foreground"><Inline text={e.summary} /></p>}
                  {e.params.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {e.params.map((p) => (
                        <span key={p.in + p.name} className="mr-3 inline-block">
                          <code className="font-mono text-foreground">{p.name}</code> ({p.in}{p.required ? ", required" : ""})
                        </span>
                      ))}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
