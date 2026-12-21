import { ApiError, jsonBody, route } from "@/lib/api/session";
import { loadTutorOptions } from "@/lib/learner/tutor";
import { saveTutorChoice } from "@/lib/services/accounts";

// The characters, voices and names this learner can choose from.
export const GET = route(["student", "adult"], async ({ supabase, user }) => {
  const options = await loadTutorOptions(supabase, user.id);
  if (!options) throw new ApiError(404, "Learner not found.");
  const { learner, ...rest } = options;
  return {
    current: { character: learner.tutor_character, voice: learner.tutor_voice, name: learner.tutor_name },
    ...rest,
  };
});

// { tutor_character, tutor_voice, tutor_name }
export const PUT = route(["student", "adult"], async ({ supabase, user }, request) => {
  const res = await saveTutorChoice(supabase, user.id, await jsonBody(request));
  if (!res.ok) throw new ApiError(400, res.error);
  return { ok: true };
});
