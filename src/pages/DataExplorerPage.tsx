import { DataExplorer } from "@/components/data-explorer/DataExplorer";
import { Page } from "@/components/layout/Page";

export default function DataExplorerPage() {
  return (
    <Page title="Data Explorer" subtitle="The blocks, transactions and operations BlocRA stores, newest first">
      <DataExplorer />
    </Page>
  );
}