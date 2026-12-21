import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { saveContentItem } from "@/app/admin/content-actions";
import { KIND_LABEL } from "@/lib/admin/content";

type Item = { id?: string; kind: string; title?: string | null; body?: string; correction?: string | null; sort_order?: number };

export function ContentItemForm({ topicId, item }: { topicId: string; item: Item }) {
  const isMistake = item.kind === "common_mistake";
  return (
    <ActionForm action={saveContentItem}>
      {item.id && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="topic_id" value={topicId} />
      <Field label="Type">
        <Select name="kind" defaultValue={item.kind}>
          {Object.entries(KIND_LABEL).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </Select>
      </Field>
      <Field label="Short title" hint="Optional. Helps you find it later.">
        <Input name="title" defaultValue={item.title ?? ""} maxLength={160} />
      </Field>
      <Field
        label={isMistake ? "The mistake" : "Content"}
        hint={
          item.kind === "worked_example"
            ? "Show every step, one per line."
            : isMistake
              ? "What students get wrong, in plain words."
              : "One idea at a time, in plain words, with one example."
        }
      >
        <Textarea name="body" rows={10} defaultValue={item.body ?? ""} required />
      </Field>
      {isMistake && (
        <Field label="How to put it right">
          <Textarea name="correction" rows={4} defaultValue={item.correction ?? ""} required />
        </Field>
      )}
      <Field label="Order"><Input name="sort_order" type="number" defaultValue={item.sort_order ?? 0} /></Field>
      <SubmitButton>{item.id ? "Save changes" : "Save draft"}</SubmitButton>
    </ActionForm>
  );
}
