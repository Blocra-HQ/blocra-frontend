// Documentation: what every page does, what the figures mean, the report
// and verification flow, the CLI and the API. A contents list on the left
// (a menu on phones) follows the section you are reading.
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Code2,
  Compass,
  Users,
  Database,
  FileBarChart,
  Gauge,
  HelpCircle,
  Keyboard,
  Layers,
  Rocket,
  Settings as SettingsIcon,
  ShieldCheck,
  Terminal,
  Wallet,
} from "lucide-react";
import { Page } from "@/components/layout/Page";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { usePreferences } from "@/contexts/PreferencesContext";
import { API_CONFIG } from "@/config/api";
import { cn } from "@/lib/utils";
import { ReportFlow } from "@/components/reports/ReportFlow";

const TOC = [
  { id: "start", label: "Getting started", icon: Rocket },
  { id: "map", label: "How it fits together", icon: Compass },
  { id: "dashboard", label: "Network dashboard", icon: Gauge },
  { id: "contracts", label: "Contract Analysis", icon: Activity },
  { id: "reports", label: "Traction reports", icon: FileBarChart },
  { id: "verify", label: "Verifying reports", icon: ShieldCheck },
  { id: "build", label: "Queries & dashboards", icon: Database },
  { id: "account", label: "Account & wallet", icon: Wallet },
  { id: "settings", label: "Settings & your RPC", icon: SettingsIcon },
  { id: "data", label: "Where the data comes from", icon: Layers },
  { id: "cli", label: "Command line (CLI)", icon: Terminal },
  { id: "api", label: "API", icon: Code2 },
  { id: "shortcuts", label: "Keyboard shortcuts", icon: Keyboard },
  { id: "faq", label: "FAQ", icon: HelpCircle },
];

function Section({ id, title, icon: Icon, children }: { id: string; title: string; icon: React.ElementType; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-b pb-10 last:border-0">
      <h2 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
          <Icon className="h-5 w-5" />
        </span>
        {title}
      </h2>
      <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-muted-foreground [&_strong]:text-foreground [&_h3]:mt-6 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-foreground">
        {children}
      </div>
    </section>
  );
}

function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-lg border bg-muted/50 p-3 text-xs text-foreground"><code>{children}</code></pre>;
}

function C({ children }: { children: ReactNode }) {
  return <code className="rounded bg-muted px-1.5 py-0.5 text-[13px] text-foreground">{children}</code>;
}

function Terms({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 rounded-xl border p-4 sm:grid-cols-[12rem_1fr]">
      {items.map(([term, def]) => (
        <div key={term} className="contents">
          <dt className="font-medium text-foreground">{term}</dt>
          <dd className="-mt-2 sm:mt-0">{def}</dd>
        </div>
      ))}
    </dl>
  );
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="space-y-3">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}

const QUICK = [
  { to: "/", icon: Gauge, title: "See the network live", body: "Stellar's latest ledgers: activity, fees, success rate, capacity." },
  { to: "/contract-events-eda", icon: Activity, title: "Analyze a contract", body: "Paste a Soroban contract id and see who uses it and how." },
  { to: "/reports", icon: FileBarChart, title: "Get a traction report", body: "A signed usage report for any period, ready to share." },
];

export default function Docs() {
  const [active, setActive] = useState("start");
  const { startTour } = usePreferences();

  // Highlight the section being read.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-80px 0px -70% 0px" },
    );
    TOC.forEach((t) => {
      const el = document.getElementById(t.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const api = API_CONFIG.baseUrl;

  return (
    <Page title="Documentation" subtitle="How BlocRA works and how to use every part of it">
      <div className="grid gap-8 lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <select className="w-full rounded-lg border bg-background px-3 py-2 text-sm lg:hidden" value={active} onChange={(e) => go(e.target.value)} aria-label="Jump to section">
            {TOC.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <nav className="hidden space-y-0.5 lg:block" aria-label="Contents">
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">Contents</p>
            {TOC.map((t) => (
              <button
                key={t.id}
                onClick={() => go(t.id)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-sm transition-colors",
                  active === t.id ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <t.icon className="h-4 w-4 shrink-0" /> {t.label}
              </button>
            ))}
          </nav>
        </aside>

        <article className="min-w-0 max-w-4xl space-y-10">
          <Section id="start" title="Getting started" icon={Rocket}>
            <p>
              <strong>BlocRA</strong> is blockchain analytics built Stellar first. It collects every Stellar ledger, so you can watch
              the network live, see how any Soroban contract or Stellar asset is used, and produce traction reports that BlocRA
              signs, so anyone can check that the numbers weren't changed. 36 other chains (Starknet, Solana, EVM networks and
              Cosmos chains) are there for comparison.
            </p>
            <div className="grid gap-3 sm:grid-cols-3 stagger">
              {QUICK.map((q) => (
                <Link key={q.to} to={q.to} className="lift group rounded-xl border p-4 text-foreground">
                  <q.icon className="h-5 w-5" />
                  <p className="mt-3 font-semibold">{q.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{q.body}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium">
                    Open <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </Link>
              ))}
            </div>
            <p>
              New here? <button onClick={startTour} className="font-medium text-foreground underline underline-offset-4">Take the one-minute tour</button>.
              You don't need an account: queries and dashboards save in your browser, and signing in keeps dashboards in your account.
            </p>
          </Section>

          <Section id="map" title="How it fits together" icon={Compass}>
            <p>
              BlocRA has four stages. Each is a page in the sidebar, and each one hands off to the next: you look at the network, dig into a
              contract, turn what you found into a signed report, and anyone can check that report.
            </p>
            <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] sm:items-stretch">
              {[
                { to: "/", icon: Gauge, step: "Explore", page: "Dashboard", body: "What is happening on Stellar right now." },
                { to: "/contract-events-eda", icon: Activity, step: "Analyze", page: "Contract Analysis", body: "Who uses one contract, and how." },
                { to: "/reports", icon: FileBarChart, step: "Report", page: "Reports", body: "A signed usage report for any period." },
                { to: "/verify-report", icon: ShieldCheck, step: "Verify", page: "Verify Report", body: "Anyone checks the report is genuine." },
              ].flatMap((s, i, all) => {
                const card = (
                  <Link key={s.to} to={s.to} className="lift group flex flex-col rounded-xl border p-4 text-foreground">
                    <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{i + 1}. {s.step}</span>
                    <span className="mt-2 flex items-center gap-2 font-semibold"><s.icon className="h-4 w-4" /> {s.page}</span>
                    <span className="mt-1 text-sm text-muted-foreground">{s.body}</span>
                  </Link>
                );
                return i < all.length - 1
                  ? [card, <span key={`a${i}`} className="flex items-center justify-center text-muted-foreground" aria-hidden="true"><ArrowRight className="h-5 w-5 rotate-90 sm:rotate-0" /></span>]
                  : [card];
              })}
            </div>
            <h3>Two kinds of people use it</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border p-4">
                <p className="flex items-center gap-2 font-semibold text-foreground"><Rocket className="h-4 w-4" /> A project team</p>
                <p className="mt-1 text-sm">Analyzes its contract, builds a traction report for a grant or investor update, downloads the signed file and
                optionally publishes it on Stellar. Pages: Contract Analysis → Reports.</p>
              </div>
              <div className="rounded-xl border p-4">
                <p className="flex items-center gap-2 font-semibold text-foreground"><Users className="h-4 w-4" /> A reviewer or investor</p>
                <p className="mt-1 text-sm">Receives a report file and drops it on Verify Report, no account needed, to confirm BlocRA signed it and
                nothing was changed. They can rebuild the same report on Reports to see fresher numbers.</p>
              </div>
            </div>
            <h3>The report journey</h3>
            <p>The same four steps appear at the top of the Reports and Verify pages, so you always know where you are:</p>
            <ReportFlow current="build" progress={false} />
            <ol className="list-decimal space-y-1 pl-5">
              <li><strong>Build</strong> on Reports: choose a contract or asset and a time frame.</li>
              <li><strong>Download</strong> the signed <C>.md</C> (readable, verifiable) or <C>.json</C> (data). The PDF is for reading only.</li>
              <li><strong>Publish</strong> (optional): record the file's fingerprint on Stellar with your Freighter wallet.</li>
              <li><strong>Verify</strong>: whoever receives the file checks it on Verify Report or with <C>blocra verify</C>.</li>
            </ol>
          </Section>

          <Section id="dashboard" title="Network dashboard" icon={Gauge}>
            <p>
              The home page shows the selected chain's latest ledger (or block) and charts of recent ones. Pick the chain in the
              sidebar. On Stellar it refreshes every 10 seconds, on other chains every 30; you can change that in Settings.
            </p>
            <Terms
              items={[
                ["Total transactions", "Transactions in the latest ledger, successful and failed."],
                ["Active users", "Different accounts that sent a transaction in the ledger."],
                ["Operations", "Operations applied (a Stellar transaction holds one or more)."],
                ["Fees", "Fees paid in the ledger, in XLM (or the chain's fee token)."],
                ["Success rate", "Share of transactions that succeeded."],
                ["Ledger utilization", "Operations in the ledger's transaction set out of its limit (1,000 on Stellar mainnet). On EVM chains: gas used of the gas limit."],
                ["Ledger time", "Seconds between the last two ledgers (about 5–6 s on Stellar)."],
              ]}
            />
            <p>
              Charts start from the ledgers the backend has stored (the last 60) and grow as new ones arrive. A figure the backend
              can't read exactly shows as <C>—</C> with a note, rather than a guess.
            </p>
          </Section>

          <Section id="contracts" title="Contract Analysis" icon={Activity}>
            <Steps
              items={[
                <>Open <Link className="text-foreground underline" to="/contract-events-eda">Contract Analysis</Link>. With Stellar selected, pick one of the most active contracts or paste a contract id (it starts with <C>C</C>).</>,
                <>Optionally give it a name, or add more contracts to compare them.</>,
                <>Press <strong>Analyze</strong>. BlocRA reads the contract's events and shows its event mix, users, transfer volume, top callers and activity over time.</>,
                <>Export the events as CSV or JSON, or open the results in the Dashboard Builder to keep them.</>,
              ]}
            />
            <p>
              Other chains work the same way with their own address format (for example <C>0x…</C> on EVM chains). Stellar contracts
              also get a verifiable traction report: use the link under the results or the Reports page.
            </p>
          </Section>

          <Section id="reports" title="Traction reports" icon={FileBarChart}>
            <p>
              A traction report shows how much a Soroban contract or a Stellar asset is really used, computed by BlocRA from every
              ledger and signed with BlocRA's key. Projects share them with grant reviewers, investors and users.
            </p>
            <Steps
              items={[
                <>Choose <strong>Contract</strong> or <strong>Asset</strong> (<C>XLM</C> or <C>CODE:ISSUER</C>).</>,
                <>Choose the time frame: Today, 7, 30 or 90 days, 1 year, All time, or Custom dates. Dates are UTC and both ends are included.</>,
                <>Pick a subject from the most active list, or paste its id, and press <strong>Generate report</strong>.</>,
                <>Download it. The <C>.md</C> and <C>.json</C> files carry BlocRA's signature; the PDF is a rendering for reading.</>,
              ]}
            />
            <h3>What's in a report</h3>
            <Terms
              items={[
                ["Active accounts", "Accounts that used the contract or asset in the period; new and returning ones are counted separately."],
                ["Calls / payments", "How many times it was used, and the share that failed."],
                ["Concentration", "How much of the activity comes from the busiest accounts."],
                ["Bot share", "Activity from accounts that behave like automated ones."],
                ["Relayed calls", "Calls submitted by declared relayers on behalf of users."],
                ["Rank", "Position among all contracts or assets active in the same period."],
              ]}
            />
            <h3>Relayers</h3>
            <p>
              If your app submits transactions for users through a relayer or fee sponsor, users who sign their own authorization are
              found automatically. List only relayers that sign everything themselves, so their calls are reported separately instead of
              counting as one very active user.
            </p>
            <h3>Publishing on Stellar</h3>
            <p>
              <strong>Publish on Stellar</strong> records the exported file's fingerprint (sha256) in BlocRA's report registry contract,
              signed with your Freighter wallet. It's optional: a signed report is valid without it, but publishing gives a public,
              timestamped record that you can also revoke.
            </p>
          </Section>

          <Section id="verify" title="Verifying reports" icon={ShieldCheck}>
            <p>
              Open <Link className="text-foreground underline" to="/verify-report">Verify Report</Link> and drop a report file. Two checks run, entirely in your browser (the file is never uploaded):
            </p>
            <Terms
              items={[
                ["Signature", <>For <C>.md</C> and <C>.json</C> files: the report was signed by BlocRA's key and not a character was changed since. Editing one number makes it fail.</>],
                ["Registry", "For any file, PDF included: whether this exact file was published on Stellar, by whom and when, and whether it was revoked."],
              ]}
            />
            <p>
              The same signature check runs offline with the CLI: <C>blocra verify report.md</C>.
            </p>
          </Section>

          <Section id="build" title="Queries & dashboards" icon={Database}>
            <p>
              The <strong>Query Editor</strong> runs SQL over the data BlocRA collects (ledgers, transactions, operations, contract
              events and daily totals); the editor lists every table and column. Save queries to your <strong>Library</strong>, then turn
              them into charts and KPI widgets in the <strong>Dashboard Builder</strong>, or start from the ready-made <strong>Stellar Network Pulse</strong> template. Signed out, dashboards save in this browser; signed in, they save to your account.
            </p>
          </Section>

          <Section id="account" title="Account & wallet" icon={Wallet}>
            <p>
              Sign in with an email and password, or with the <strong>Freighter</strong> Stellar wallet (the wallet button at the top):
              Freighter signs a one-time message, no transaction and no fee. Browsing and building never need an account. Signed in, your dashboards are kept with your account and you can
              set your avatar and name in Settings.
            </p>
          </Section>

          <Section id="settings" title="Settings & your RPC" icon={SettingsIcon}>
            <p>
              Settings holds your account (avatar, name, email, password, delete), your wallet, and preferences kept in this browser:
              theme, animations, density, default chain and report period, time zone (yours or UTC), number format and dashboard refresh.
            </p>
            <p>
              Under <strong>Network & RPC</strong> you can add your own RPC endpoint for any chain. Contract Analysis and the connection
              indicator try it first. Use one if public endpoints are slow or rate-limited.
            </p>
          </Section>

          <Section id="data" title="Where the data comes from" icon={Layers}>
            <ul className="list-disc space-y-2 pl-5">
              <li><strong>Stellar:</strong> the backend reads every ledger from Horizon and contract events from Stellar RPC as they close, and stores them.</li>
              <li><strong>Coverage:</strong> figures start when collection started. Reports say how much of their period is covered; a 30-day report is complete once BlocRA has collected for 30 days.</li>
              <li><strong>Retention:</strong> individual operations are kept for 24 hours and contract events for 72 hours; daily totals per contract, asset and account are kept, which is what longer reports use.</li>
              <li><strong>Other chains:</strong> read live from public RPC endpoints (a verified list, plus yours from Settings).</li>
            </ul>
          </Section>

          <Section id="cli" title="Command line (CLI)" icon={Terminal}>
            <p>
              The <C>blocra</C> CLI fetches signed reports and verifies them, in a terminal or in CI. Nothing is computed on your machine,
              so the numbers can't be adjusted before they reach a reviewer.
            </p>
            <Code>{`cargo install --git https://github.com/Blocra-HQ/blocra-cli --locked

# once per project: pins BlocRA's signing key
blocra init --api ${api} --subject <contract id or CODE:ISSUER>

# signed .md and .json reports
blocra report --range 30d          # or --days 7, --range all, --from 2026-11-01 --to 2026-11-30

# anyone can check a report
blocra verify report.md`}</Code>
            <p>
              Prebuilt binaries are on the <a className="text-foreground underline" href="https://github.com/Blocra-HQ/blocra-cli/releases" target="_blank" rel="noreferrer">releases page</a>, and there is a GitHub Action for CI.
            </p>
          </Section>

          <Section id="api" title="API" icon={Code2}>
            <p>Everything the app shows comes from a public JSON API at <C>{`${api}/api`}</C>. The most useful endpoints:</p>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-sm">
                <tbody className="divide-y">
                  {[
                    ["GET /dashboards/stats?chain=stellar", "Latest ledger or block statistics"],
                    ["GET /dashboards/history?chain=stellar&limit=60", "Recent stored ledgers"],
                    ["GET /reports/subjects?kind=contract&range=7d", "Most active contracts or assets"],
                    ["GET /reports/traction?subject=<id>&range=30d&signed=true", "A signed traction report"],
                    ["GET /contracts/<id>/activity?range=7d", "A contract's activity over time"],
                    ["GET /contracts/<id>/events?range=24h", "Recent decoded contract events"],
                    ["GET /contracts/<id>/interface", "The contract's functions and events"],
                    ["GET /attestation/key", "BlocRA's report signing key"],
                  ].map(([e, d]) => (
                    <tr key={e}>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-foreground">{e}</td>
                      <td className="px-3 py-2">{d}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Time frames everywhere: <C>range</C> = <C>today</C>, <C>yesterday</C>, <C>all</C> or a number and unit (<C>24h</C>, <C>7d</C>, <C>2w</C>, <C>1m</C>, <C>1y</C>), or <C>from</C>/<C>to</C> as dates, ISO times or unix seconds.
            </p>
          </Section>

          <Section id="shortcuts" title="Keyboard shortcuts" icon={Keyboard}>
            <Terms
              items={[
                ["Ctrl K / ⌘K", "Search: pages, chains, actions; paste a contract id to analyze it."],
                ["Esc", "Close dialogs, the search and the tour."],
                ["← →", "Move through the tour."],
              ]}
            />
          </Section>

          <Section id="faq" title="FAQ" icon={HelpCircle}>
            <Accordion type="single" collapsible className="rounded-xl border px-4">
              {[
                ["Is BlocRA free?", "Yes. Browsing, analysis, reports and verification are free."],
                ["Which wallets work?", "Freighter, the Stellar wallet. Sign-in and publishing happen on Stellar whichever chain you analyze."],
                ["Can a project fake its numbers in a report?", "No. Reports are computed by BlocRA, not by the project, and signed. Changing any figure in the file makes verification fail."],
                ["Why does a figure show “—”?", "The source didn't return it exactly (for example an RPC that skips a field). BlocRA shows a dash instead of guessing."],
                ["Is my file uploaded when I verify it?", "No. Verification runs in your browser; only the file's fingerprint is looked up on Stellar."],
                ["Can I export data?", "Contract Analysis exports CSV, JSON and images; reports download as signed Markdown and JSON, and as PDF."],
              ].map(([q, a]) => (
                <AccordionItem key={q} value={q}>
                  <AccordionTrigger className="text-left text-foreground">{q}</AccordionTrigger>
                  <AccordionContent>{a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
            <p className="flex items-center gap-2">
              <BookOpen className="h-4 w-4" /> Still stuck? Send us a note from <Link className="text-foreground underline" to="/settings?tab=help">Settings → Help & feedback</Link>.
            </p>
          </Section>
        </article>
      </div>
    </Page>
  );
}
