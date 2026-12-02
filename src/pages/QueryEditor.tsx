import { Page, PageTip } from "@/components/layout/Page";
import { QueryEditor as QueryEditorComponent } from "@/components/query/QueryEditor";

const QueryEditor = () => (
  <Page title="Query Editor" subtitle="SQL over every collected Stellar ledger, plus sampled blocks from other chains">
    <PageTip id="query" title="Start from a sample">
      Pick a sample on the Samples tab, press Run (Ctrl+Enter), then switch the results to Chart. Save a query to reuse it, or add it to a dashboard.
    </PageTip>
    <QueryEditorComponent />
  </Page>
);

export default QueryEditor;
