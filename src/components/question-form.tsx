import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { saveQuestion } from "@/app/admin/content-actions";

type Question = {
  id?: string;
  tier?: string | null;
  difficulty?: string;
  body?: string;
  answer?: string;
  solution?: string;
  hints?: string[];
  marks?: number;
  mark_scheme?: { code: string; text: string }[];
};

export function QuestionForm({ topicId, tiers, question = {} }: { topicId: string; tiers: string[]; question?: Question }) {
  const scheme = (question.mark_scheme ?? []).map((m) => (m.code ? `${m.code}: ${m.text}` : m.text)).join("\n");
  return (
    <ActionForm action={saveQuestion}>
      {question.id && <input type="hidden" name="id" value={question.id} />}
      <input type="hidden" name="topic_id" value={topicId} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Difficulty">
          <Select name="difficulty" defaultValue={question.difficulty ?? "easy"}>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="exam">Exam level</option>
          </Select>
        </Field>
        {tiers.length > 0 && (
          <Field label="Tier">
            <Select name="tier" defaultValue={question.tier ?? ""}>
              <option value="">Both tiers</option>
              {tiers.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Marks"><Input name="marks" type="number" min={1} max={20} defaultValue={question.marks ?? 1} required /></Field>
      </div>
      <Field label="Question"><Textarea name="body" rows={5} defaultValue={question.body ?? ""} required /></Field>
      <Field label="Final answer" hint="What check_answer compares against. Keep it short, e.g. x = 4.">
        <Input name="answer" defaultValue={question.answer ?? ""} required />
      </Field>
      <Field label="Verified worked solution" hint="Every step, one per line. The tutor shows one step at a time.">
        <Textarea name="solution" rows={8} defaultValue={question.solution ?? ""} required />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Hint 1"><Textarea name="hint1" rows={3} defaultValue={question.hints?.[0] ?? ""} /></Field>
        <Field label="Hint 2"><Textarea name="hint2" rows={3} defaultValue={question.hints?.[1] ?? ""} /></Field>
      </div>
      <Field label="Mark allocation" hint="One mark per line, e.g. M1: correct method. A1: correct answer.">
        <Textarea name="mark_scheme" rows={4} defaultValue={scheme} />
      </Field>
      <SubmitButton>{question.id ? "Save changes" : "Save draft"}</SubmitButton>
    </ActionForm>
  );
}
