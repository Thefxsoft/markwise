// Shapes returned by the Markwise API (/api/v1).

export type Look = {
  shape: "round" | "circle" | "square" | "hexagon" | "drop" | "pill" | "leaf";
  ears: "tufts" | "pointed" | "round" | "tall" | "long" | "none";
  skin: string;
  accent: string;
  eye: string;
};

export type Role = "admin" | "parent" | "adult" | "student" | "none";

export type Child = {
  id: string;
  first_name: string;
  username: string | null;
  stage_code: string;
  year_group: number | null;
};

export type Me =
  | { role: "parent"; name: string | null; children: Child[] }
  | {
      role: "student" | "adult";
      learner: {
        id: string;
        firstName: string;
        tutor: { character: string; voice: string; name: string; look: Look | null } | null;
      } | null;
      enrolments: { id: string; active: boolean; course: string | null; quizDone: boolean }[];
      needsTutor: boolean;
      needsQuiz: boolean;
      openLessonId: string | null;
      nextLesson: { id: string; startsAt: string; minutes: number | null } | null;
      canEditSchedule: boolean;
    }
  | { role: "admin" | "none" };

export type Stage = {
  code: string;
  name: string;
  min_year: number | null;
  max_year: number | null;
  lesson_minutes: number | null;
  account_model: "parent_holds" | "self";
  allowed_course_stages: string[];
};
export type Course = { id: string; stage_code: string; name: string; tiers: string[]; grades: string[] };
export type Catalogue = { stages: Stage[]; courses: Course[] };

export type Turn = { seq?: number; speaker: string; text: string };
export type Helpline = { name: string; contact: string; note: string };
export type TurnResult = { tutorText: string; ended: boolean; safeguarding?: { helplines: Helpline[] } | null };
