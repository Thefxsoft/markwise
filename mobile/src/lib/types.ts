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
  | { role: "parent"; accountId: string; name: string | null; children: Child[]; billing: Billing }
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
      lessonsOn: boolean;
      breakAfterMinutes: number;
      voiceMinutesLeft: number | null;
      accountId?: string;
      billing?: Billing;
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

export type TopicProgress = {
  topicId: string;
  specRef: string;
  title: string;
  score: number | null;
  notCoveredYet: boolean;
  lastPractisedAt: string | null;
};
export type Progress = {
  course: string | null;
  tier: string | null;
  currentGrade: string | null;
  targetGrade: string | null;
  overall: number | null;
  topics: TopicProgress[];
};
export type LessonSummary = {
  id: string;
  status: string;
  mode: "voice" | "text";
  scheduledFor: string | null;
  startedAt: string | null;
  endedAt: string | null;
  minutes: number;
  summary: string | null;
  confidence: number | null;
};
export type ReportListItem = { id: string; learnerId: string; firstName: string; weekStart: string };
export type WeeklyReport = {
  weekStart: string;
  firstName: string;
  attendance: { attended: number; booked: number; minutes: number };
  topics: { title: string; before: number | null; after: number | null }[];
  strongest: string[];
  weakest: string[];
  recurringMistakes: string[];
  nextWeek: { topics: string[]; lessonsBooked: number };
  tip: string;
};

export type Billing = {
  enforced: boolean;
  hasAccess: boolean;
  plan: "standard" | "premium" | null;
  interval: "month" | "year" | "exam_pass" | null;
  status: "trialing" | "active" | "past_due" | "canceled" | "none";
  store: "app_store" | "play_store" | "test" | null;
  trialEndsAt: string | null;
  periodEnd: string | null;
  renews: boolean;
  seats: number;
  voice: { allowedMinutes: number; topupMinutes: number; usedMinutes: number; leftMinutes: number };
};
