import { ApiError, route } from "@/lib/api/session";
import { LessonError, startTextLesson } from "@/lib/tutor/lesson";

// Start a lesson (or resume the open one). The tutor's opening turn is ready
// when this returns: fetch the lesson, then /speak to hear it.
export const POST = route(["student", "adult"], async ({ user }) => {
  try {
    return await startTextLesson(user.id);
  } catch (e) {
    if (e instanceof LessonError) throw new ApiError(400, e.message);
    throw e;
  }
});
