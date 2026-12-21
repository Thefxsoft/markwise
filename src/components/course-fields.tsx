"use client";
import { useState } from "react";
import { Field, Select } from "@/components/ui";

type Course = { id: string; name: string; tiers: string[]; grades: string[] };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Course, tier and grade pickers. Options come from the course rows.
export function CourseFields({ courses, gradesLabel = "Current grade" }: { courses: Course[]; gradesLabel?: string }) {
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const course = courses.find((c) => c.id === courseId);
  return (
    <>
      <Field label="Subject and exam board">
        <Select name="course_id" value={courseId} onChange={(e) => setCourseId(e.target.value)} required>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      {course && course.tiers.length > 0 && (
        <Field label="Tier" hint="Ask the school if you're not sure.">
          <Select name="tier" required defaultValue="">
            <option value="" disabled>
              Choose a tier
            </option>
            {course.tiers.map((t) => (
              <option key={t} value={t}>
                {cap(t)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {course && course.grades.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <Field label={gradesLabel}>
            <Select name="current_grade" defaultValue="">
              <option value="">Not sure</option>
              {course.grades.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Target grade">
            <Select name="target_grade" defaultValue="">
              <option value="">Not sure</option>
              {course.grades.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
    </>
  );
}
