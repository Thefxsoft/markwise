import { Notice, Page } from "@/components/ui";

// Placeholder until the solicitor-reviewed text is ready.
export function DraftLegal({ title }: { title: string }) {
  return (
    <Page title={title}>
      <Notice tone="info">
        This is a placeholder. The final text will be reviewed by a solicitor before any child uses Markwise.
      </Notice>
    </Page>
  );
}
