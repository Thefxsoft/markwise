import { Page } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { loadTutorOptions } from "@/lib/learner/tutor";
import { TutorPicker } from "./tutor-picker";

export const metadata = { title: "Choose your tutor · Markwise" };

export default async function ChooseTutorPage() {
  const { supabase, user } = await requireRole("student", "adult");
  const options = await loadTutorOptions(supabase, user.id);
  if (!options) return null;
  const { learner } = options;
  return (
    <Page title="Choose your tutor" intro="You can change this any time. Your progress stays the same.">
      <TutorPicker
        characters={options.characters}
        voices={options.voices}
        names={options.names}
        current={{ character: learner.tutor_character, voice: learner.tutor_voice, name: learner.tutor_name }}
      />
    </Page>
  );
}
