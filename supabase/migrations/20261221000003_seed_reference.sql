-- Reference data. Only GCSE is live in the first release; the other stages are
-- defined so the app is stage-aware from day one and switch on with content.

insert into public.stages
  (code, name, min_year, max_year, min_age, max_age, lesson_minutes, max_turn_seconds, break_after_minutes,
   account_model, parent_starts_session, allowed_course_stages, tutor_style, character_set, sort_order, is_live)
values
  ('primary', 'Primary', 1, 6, 5, 11, 15, 15, 20, 'parent_holds', true, '{primary}',
   'Friendly and simple. Very short turns. Lots of praise for effort.', 'friendly', 1, false),
  ('lower_secondary', 'Lower secondary', 7, 9, 11, 14, 20, 30, 45, 'parent_holds', false, '{lower_secondary}',
   'Encouraging. Builds study habits.', 'plain', 2, false),
  ('gcse', 'GCSE', 10, 11, 14, 16, 25, 30, 45, 'parent_holds', false, '{gcse}',
   'Exam-focused. Uses mark-scheme language.', 'plain', 3, true),
  ('sixth_form', 'Sixth form', 12, 13, 16, 18, 30, 30, 45, 'parent_holds', false, '{sixth_form}',
   'Peer-like. Deeper reasoning.', 'plain', 4, false),
  ('adult', 'Adult', null, null, 18, null, null, 30, 45, 'self', false, '{gcse,sixth_form,adult}',
   'Plain, respectful and goal-driven.', 'plain', 5, false);

insert into public.subjects (code, name) values ('maths', 'Maths');
insert into public.exam_boards (code, name) values ('aqa', 'AQA');

insert into public.courses (stage_code, subject_id, exam_board_id, name, tiers, grades, is_live)
select 'gcse', s.id, b.id, 'GCSE Maths (AQA)', '{foundation,higher}', '{1,2,3,4,5,6,7,8,9}', true
  from public.subjects s, public.exam_boards b
 where s.code = 'maths' and b.code = 'aqa';
