import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Book, Layout, Activity, Search, ArrowLeft, FileCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function Docs() {
  const navigate = useNavigate();

  return (
    <div className="w-full px-2 py-3 space-y-6">
      
      {/* Back to Dashboard Button */}
      <div className="flex items-center gap-4">
        <Button 
          variant="outline" 
          size="sm"
          onClick={() => navigate('/')}
          className="flex items-center gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Button>
      </div>

      {/* Introduction Section */}
      <section className="space-y-4 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          BlocRA Documentation
        </h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
          Welcome to BlocRA (Blockchain Research Analysis), analytics for Stellar first, with 36 other chains for comparison: explore network activity, analyze Soroban contracts, build dashboards, and produce traction reports anyone can verify on Stellar.
        </p>
      </section>

      <Separator />

      {/* Key Features Section */}
      <section className="space-y-6">
        <h2 className="text-2xl font-semibold tracking-tight">Key Features</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">

          <Card className="bg-card/50 border-border/50 hover:border-primary/50 transition-colors">
            <CardHeader>
              <Search className="w-10 h-10 text-primary mb-2" />
              <CardTitle>Contract Analysis</CardTitle>
              <CardDescription>Exploratory Data Analysis for Contracts</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Paste a Soroban contract address to see its events, users, transfer volume, top callers and activity over time. EVM and Starknet contracts work too, for comparison.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-card/50 border-border/50 hover:border-primary/50 transition-colors">
            <CardHeader>
              <Layout className="w-10 h-10 text-primary mb-2" />
              <CardTitle>Dashboard Builder</CardTitle>
              <CardDescription>Create Custom Analytics Views</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Build your own professional dashboards using a drag-and-drop interface. Add charts, KPI widgets, and heatmaps tailored to your specific monitoring needs.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-card/50 border-border/50 hover:border-primary/50 transition-colors">
            <CardHeader>
              <Activity className="w-10 h-10 text-primary mb-2" />
              <CardTitle>Network Stats</CardTitle>
              <CardDescription>Real-time Network Monitoring</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Live stats for the selected chain's latest ledger or block: transactions, active users, fees, success rate and operation types. Stellar is the default chain.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-card/50 border-border/50 hover:border-primary/50 transition-colors">
            <CardHeader>
              <FileCheck className="w-10 h-10 text-primary mb-2" />
              <CardTitle>Traction Reports</CardTitle>
              <CardDescription>Verifiable Usage Reports</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Signed reports of a Soroban contract's or asset's usage over any time frame: active and returning accounts, failure rate and more. Anyone can verify them on the Verify page or with the blocra CLI.
              </p>
            </CardContent>
          </Card>

        </div>
      </section>

      <Separator />

      {/* Getting Started Section */}
      <section className="space-y-6">
        <div className="flex items-center gap-2">
          <Book className="w-6 h-6 text-primary" />
          <h2 className="text-2xl font-semibold tracking-tight">Getting Started</h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <h3 className="text-xl font-medium">1. Connect Your Wallet</h3>
            <p className="text-muted-foreground">
              Click the wallet icon in the top right corner to connect Freighter, the Stellar wallet. You need it to sign in, save dashboards and publish reports on Stellar. Browsing analytics works without a wallet.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-xl font-medium">2. Analyze a Contract</h3>
            <p className="text-muted-foreground">
              Open "Contract Analysis" and paste a Soroban contract address (it starts with C). BlocRA fetches its events and activity and charts them. Pick another chain in the chain selector to analyze contracts there.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-xl font-medium">3. Build a Dashboard</h3>
            <p className="text-muted-foreground">
              Go to "Dashboard Builder". Click "Create New Dashboard", give it a name, and start adding widgets. You can resize and rearrange them to fit your workflow.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-xl font-medium">4. Get a Traction Report</h3>
            <p className="text-muted-foreground">
              Open "Reports", choose a contract or asset and a time frame (today, the last 7 or 30 days, all time, or custom dates), and download the signed report. The main "Dashboard" shows live network health.
            </p>
          </div>
        </div>
      </section>

      <Separator />

      {/* FAQ Section */}
      <section className="space-y-6">
        <h2 className="text-2xl font-semibold tracking-tight">Frequently Asked Questions</h2>
        <Accordion type="single" collapsible className="w-full">

          <AccordionItem value="item-1">
            <AccordionTrigger>Is BlocRA free to use?</AccordionTrigger>
            <AccordionContent>
              Yes, BlocRA is free to use.
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="item-2">
            <AccordionTrigger>Which wallets are supported?</AccordionTrigger>
            <AccordionContent>
              Freighter, the Stellar wallet. Sign-in and publishing reports happen on Stellar, whichever chain you are analyzing.
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="item-3">
            <AccordionTrigger>Can I export my data?</AccordionTrigger>
            <AccordionContent>
              Yes. Contract Analysis exports CSV, JSON and images, summaries download as PDF or DOCX, and traction reports download as signed Markdown or JSON.
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="item-4">
            <AccordionTrigger>How accurate is the data?</AccordionTrigger>
            <AccordionContent>
              Stellar data comes from Horizon and Stellar RPC: the backend collects every ledger, so dashboards and reports run on complete data from when collection started. Other chains are read from public RPC nodes. Figures that can't be read exactly show as "—" with a note.
            </AccordionContent>
          </AccordionItem>

        </Accordion>
      </section>

    </div>
  );
}