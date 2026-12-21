import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Card, StatusBadge } from "@/components/ui";
import { setContentStatus } from "@/app/admin/content-actions";

type Props = {
  table: "content_items" | "questions";
  id: string;
  status: string;
  authorId: string | null;
  checkerId: string | null;
  checkedAt: string | null;
  me: string;
  names: Map<string, string>;
};

function StatusButton({ table, id, status, label }: { table: string; id: string; status: string; label: string }) {
  return (
    <ActionForm action={setContentStatus}>
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <SubmitButton>{label}</SubmitButton>
    </ActionForm>
  );
}

// Who wrote it, who checked it, and the next step in the review.
export function WorkflowPanel({ table, id, status, authorId, checkerId, checkedAt, me, names }: Props) {
  const who = (uid: string | null) => (!uid ? "unknown" : uid === me ? "you" : (names.get(uid) ?? "a former admin"));
  const isAuthor = authorId === me;
  return (
    <Card>
      <div className="flex items-center gap-3">
        <StatusBadge status={status} />
        <span className="text-sm text-slate-700">
          Written by {who(authorId)}
          {checkerId && checkedAt && `, checked by ${who(checkerId)} on ${new Date(checkedAt).toLocaleDateString("en-GB")}`}
        </span>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {status === "draft" && <StatusButton table={table} id={id} status="in_review" label="Send for checking" />}
        {status === "in_review" && !isAuthor && (
          <StatusButton table={table} id={id} status="live" label="Checked: approve and publish" />
        )}
        {status === "in_review" && <StatusButton table={table} id={id} status="draft" label="Send back to draft" />}
        {status === "live" && <StatusButton table={table} id={id} status="retired" label="Retire" />}
        {status === "retired" && <StatusButton table={table} id={id} status="draft" label="Restore as draft" />}
      </div>
      {status === "in_review" && isAuthor && (
        <p className="mt-2 text-sm text-slate-700">A second teacher needs to check this before it can go live.</p>
      )}
    </Card>
  );
}
