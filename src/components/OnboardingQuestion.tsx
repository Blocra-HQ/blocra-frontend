// "How did you hear about BlocRA?": asked once, right after a new account's
// first sign-in. One tap answers it; "Skip" records "Skipped" so it isn't
// asked again. The answers feed the admin page's sign-up sources.
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { usePreferences } from "@/contexts/PreferencesContext";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { label: "Search engine", emoji: "🔍" },
  { label: "X (Twitter)", emoji: "🐦" },
  { label: "GitHub", emoji: "🐙" },
  { label: "Hackathon or event", emoji: "🏁" },
  { label: "Friend or colleague", emoji: "🤝" },
  { label: "Discord or Telegram", emoji: "💬" },
  { label: "Blog or newsletter", emoji: "📰" },
  { label: "AI assistant", emoji: "🤖" },
];

export function OnboardingQuestion() {
  const { user, needsOnboarding, answerOnboarding } = useAuth();
  const { startTour } = usePreferences();
  const [other, setOther] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  if (!user || !needsOnboarding) return null;

  const answer = async (value: string) => {
    setBusy(value);
    try {
      await answerOnboarding(value);
      if (value !== "Skipped") toast.success("Thanks!");
      startTour();
    } catch {
      toast.error("Couldn't save that. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && answer("Skipped")}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl tracking-tight">Welcome to BlocRA, {user.displayName}.</DialogTitle>
          <DialogDescription>One quick question: how did you hear about us?</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          {OPTIONS.map((o) => (
            <button
              key={o.label}
              type="button"
              disabled={busy !== null}
              onClick={() => answer(o.label)}
              className={cn(
                "glass glass-hover flex items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-sm transition disabled:opacity-60",
                busy === o.label && "ring-2 ring-primary",
              )}
            >
              <span aria-hidden="true">{o.emoji}</span>
              {o.label}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (other.trim()) answer(other.trim().slice(0, 120));
          }}
        >
          <input
            value={other}
            onChange={(e) => setOther(e.target.value)}
            maxLength={120}
            placeholder="Somewhere else…"
            aria-label="Somewhere else"
            className="glass h-10 min-w-0 flex-1 rounded-full px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Button type="submit" disabled={!other.trim() || busy !== null}>
            {busy && busy === other.trim() ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send"}
          </Button>
        </form>
        <button type="button" onClick={() => answer("Skipped")} disabled={busy !== null} className="mx-auto text-xs text-muted-foreground hover:text-foreground">
          Skip
        </button>
      </DialogContent>
    </Dialog>
  );
}
