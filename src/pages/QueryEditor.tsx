import { Page, PageTip } from "@/components/layout/Page";
import { QueryEditor as QueryEditorComponent } from "@/components/query/QueryEditor";

const QueryEditor = () => (
  <Page title="Query Editor" subtitle="SQL over every collected ledger">
    <PageTip id="query" title="Start from a sample">
      Pick one in Samples, press Run, then switch the results to Chart.
    </PageTip>
    <QueryEditorComponent />
  </Page>
);

export default QueryEditor;
