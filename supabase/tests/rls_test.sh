#!/usr/bin/env bash
# Checks the schema rules and row-level security against a plain Postgres
# with a stub of Supabase's auth schema (supabase/tests/auth_stub.sql).
# Usage: PSQL="psql -h host -p port -U postgres -d db" supabase/tests/rls_test.sh
set -u
PSQL=${PSQL:?set PSQL to a psql command for a database with the migrations applied}
pass=0; fail=0

P1=11111111-1111-1111-1111-111111111111   # parent
P2=22222222-2222-2222-2222-222222222222   # another parent
C1=33333333-3333-3333-3333-333333333333   # P1's child login
A1=44444444-4444-4444-4444-444444444444   # adult learner
ADM=55555555-5555-5555-5555-555555555555  # admin
L1=66666666-6666-6666-6666-666666666666   # learner row for C1
L2=88888888-8888-8888-8888-888888888888   # P1's second child

as() { # as <role> <uid|-> <sql>
  local role=$1 uid=$2 sql=$3
  local claim=""; [ "$uid" != "-" ] && claim="set local request.jwt.claim.sub = '$uid';"
  $PSQL -v ON_ERROR_STOP=1 -qtA -c "begin; set local role $role; $claim $sql; commit;" 2>&1
}
ok()   { local name=$1; shift; out=$(as "$@"); if [ $? -eq 0 ]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL (expected ok): $name -> $out"; fi; }
bad()  { local name=$1; shift; out=$(as "$@"); if [ $? -ne 0 ]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL (expected error): $name -> $out"; fi; }
eq()   { local name=$1 want=$2; shift 2; out=$(as "$@" | tail -n +1 | grep -v '^\(BEGIN\|SET\|COMMIT\)$' | tr '\n' ' ' | sed 's/ *$//'); if [ "$out" = "$want" ]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: $name: want [$want] got [$out]"; fi; }

# --- setup as postgres -------------------------------------------------------
$PSQL -qtA -v ON_ERROR_STOP=1 >/dev/null <<SQL
insert into auth.users (id, email) values
 ('$P1','p1@example.com'), ('$P2','p2@example.com'), ('$C1','c1@learners.example'),
 ('$A1','a1@example.com'), ('$ADM','admin@example.com');
insert into public.admins (user_id) values ('$ADM');
SQL

# --- accounts ----------------------------------------------------------------
ok  "parent creates account"            authenticated $P1 "select public.create_account('parent','Sam','2026-12-21')"
ok  "second parent creates account"     authenticated $P2 "select public.create_account('parent','Alex','2026-12-21')"
bad "account cannot be created twice"   authenticated $P1 "select public.create_account('parent','Sam','2026-12-21')"
bad "anon cannot create account"        anon - "select public.create_account('parent','X','v1')"
ok  "adult creates account"             authenticated $A1 "select public.create_account('adult','Jo','2026-12-21')"
eq  "parent consents recorded"  4        authenticated $P1 "select count(*) from public.consents"
eq  "adult gets own learner row" "adult 1" authenticated $A1 "select stage_code || ' ' || is_account_holder::int from public.learners"
eq  "roles" "parent"                     authenticated $P1 "select public.my_role()"
eq  "admin role" "admin"                 authenticated $ADM "select public.my_role()"
bad "parent cannot set stripe id"       authenticated $P1 "update public.accounts set stripe_customer_id='cus_x' where id='$P1'"
eq  "parent sees only own account" 1     authenticated $P1 "select count(*) from public.accounts"

# --- learners (server creates them with the service role) ---------------------
ok  "service adds child"  service_role - "insert into public.learners (id, account_id, auth_user_id, first_name, stage_code, year_group, username, pin_hash) values ('$L1','$P1','$C1','Mia','gcse',10,'mia10','hash')"
bad "child year must fit stage"      service_role - "insert into public.learners (account_id, first_name, stage_code, year_group) values ('$P1','Tom','gcse',12)"
bad "child cannot be on adult acct"  service_role - "insert into public.learners (account_id, first_name, stage_code, year_group) values ('$A1','Tom','gcse',10)"
bad "adult stage needs adult acct"   service_role - "insert into public.learners (account_id, is_account_holder, first_name, stage_code) values ('$P1',true,'Tom','adult')"
ok  "child 2" service_role - "insert into public.learners (id, account_id, first_name, stage_code, year_group) values ('$L2','$P1','B','gcse',10)"
ok  "child 3" service_role - "insert into public.learners (account_id, first_name, stage_code, year_group) values ('$P1','C','gcse',11)"
ok  "child 4" service_role - "insert into public.learners (account_id, first_name, stage_code, year_group) values ('$P1','D','gcse',11)"
bad "no 5th child" service_role - "insert into public.learners (account_id, first_name, stage_code, year_group) values ('$P1','E','gcse',11)"

eq  "parent sees 4 children" 4          authenticated $P1 "select count(*) from public.learners"
eq  "other parent sees none" 0          authenticated $P2 "select count(*) from public.learners"
eq  "child sees only self" "Mia"        authenticated $C1 "select first_name from public.learners"
eq  "child role" "student"              authenticated $C1 "select public.my_role()"
bad "child cannot read pin hash"        authenticated $C1 "select pin_hash from public.learners"
bad "parent cannot read pin hash"       authenticated $P1 "select pin_hash from public.learners"
bad "parent cannot set pin hash"        authenticated $P1 "update public.learners set pin_hash='x' where id='$L1'"
bad "parent cannot change stage"        authenticated $P1 "update public.learners set stage_code='primary' where id='$L1'"
ok  "child picks tutor"                 authenticated $C1 "update public.learners set tutor_character='owl', tutor_voice='v1', tutor_name='Ada' where id='$L1'"
bad "child cannot rename self"          authenticated $C1 "update public.learners set first_name='Boss' where id='$L1'"
ok  "parent updates year"               authenticated $P1 "update public.learners set year_group=11 where id='$L1'"
eq  "other parent update hits 0 rows" "" authenticated $P2 "update public.learners set first_name='Hack' where id='$L1' returning id"
bad "child cannot create account"       authenticated $C1 "select public.create_account('parent','Mia','v1')"

# --- enrolments ----------------------------------------------------------------
COURSE="(select id from public.courses where name='GCSE Maths (AQA)')"
ok  "parent enrols child"               authenticated $P1 "insert into public.enrolments (learner_id, course_id, tier, current_grade, target_grade) values ('$L1', $COURSE, 'higher', '5', '7')"
bad "bad tier rejected"                 service_role - "insert into public.enrolments (learner_id, course_id, tier) values ('$L2', $COURSE, 'medium')"
bad "child cannot enrol self"           authenticated $C1 "insert into public.enrolments (learner_id, course_id, tier) values ('$L1', $COURSE, 'foundation')"
bad "other parent cannot enrol"         authenticated $P2 "insert into public.enrolments (learner_id, course_id, tier) values ('$L2', $COURSE, 'higher')"
eq  "child sees own enrolment" 1        authenticated $C1 "select count(*) from public.enrolments"

# --- schedules -----------------------------------------------------------------
ok  "parent schedules lesson"           authenticated $P1 "insert into public.schedules (learner_id, day_of_week, start_time, duration_minutes) values ('$L1', 1, '17:00', 25)"
bad "no lessons ending after 10pm"      authenticated $P1 "insert into public.schedules (learner_id, day_of_week, start_time, duration_minutes) values ('$L1', 1, '21:45', 25)"
bad "no lessons before 6am"             authenticated $P1 "insert into public.schedules (learner_id, day_of_week, start_time, duration_minutes) values ('$L1', 1, '05:30', 25)"
bad "child cannot change schedule"      authenticated $C1 "insert into public.schedules (learner_id, day_of_week, start_time, duration_minutes) values ('$L1', 2, '17:00', 25)"
eq  "child sees schedule" 1             authenticated $C1 "select count(*) from public.schedules"

# --- reference data and content ------------------------------------------------
eq  "anon sees only live stages" "gcse" anon - "select string_agg(code, ',') from public.stages"
eq  "anon sees live course" 1           anon - "select count(*) from public.courses"
bad "parent cannot add course"          authenticated $P1 "insert into public.courses (stage_code, subject_id, name) select 'gcse', id, 'X' from public.subjects limit 1"
ok  "admin adds topic"                  authenticated $ADM "insert into public.topics (course_id, stage_code, spec_ref, title, status) values ($COURSE, 'primary', 'N1', 'Ordering numbers', 'live')"
eq  "topic stage comes from course" gcse authenticated $ADM "select stage_code from public.topics where spec_ref='N1'"
TOPIC="(select id from public.topics where spec_ref='N1')"
bad "question cannot go live unchecked" authenticated $ADM "insert into public.questions (topic_id, stage_code, difficulty, body, answer, solution, marks, status) values ($TOPIC, 'gcse', 'easy', 'q', 'a', 's', 1, 'live')"
bad "author cannot check own question"  authenticated $ADM "insert into public.questions (topic_id, stage_code, difficulty, body, answer, solution, marks, status, author_id, checker_id, checked_at) values ($TOPIC, 'gcse', 'easy', 'q', 'a', 's', 1, 'live', '$ADM', '$ADM', now())"
ok  "second checker makes it live"      authenticated $ADM "insert into public.questions (topic_id, stage_code, difficulty, body, answer, solution, marks, status, author_id, checker_id, checked_at) values ($TOPIC, 'gcse', 'easy', 'q', 'a', 's', 1, 'live', '$P2', '$ADM', now())"
eq  "child cannot see questions" 0      authenticated $C1 "select count(*) from public.questions"
eq  "child sees live topic titles" 1    authenticated $C1 "select count(*) from public.topics"

# --- lessons, transcripts, flags ----------------------------------------------
ok  "server writes lesson"  service_role - "insert into public.lessons (id, learner_id, stage_code, status) values ('77777777-7777-7777-7777-777777777777', '$L1', 'gcse', 'completed'); insert into public.lesson_turns (lesson_id, seq, speaker, text) values ('77777777-7777-7777-7777-777777777777', 1, 'tutor', 'Hello')"
eq  "parent reads transcript" 1         authenticated $P1 "select count(*) from public.lesson_turns"
eq  "other parent cannot" 0             authenticated $P2 "select count(*) from public.lesson_turns"
bad "child cannot write transcript"     authenticated $C1 "insert into public.lesson_turns (lesson_id, seq, speaker, text) values ('77777777-7777-7777-7777-777777777777', 2, 'tutor', 'fake')"
ok  "child reports a mistake"           authenticated $C1 "insert into public.flags (kind, learner_id, lesson_id, raised_by, reason) values ('mistake', '$L1', '77777777-7777-7777-7777-777777777777', 'learner', 'wrong answer')"
bad "child cannot raise safeguarding"   authenticated $C1 "insert into public.flags (kind, learner_id, raised_by) values ('safeguarding', '$L1', 'learner')"
bad "other parent cannot flag"          authenticated $P2 "insert into public.flags (kind, learner_id, raised_by) values ('mistake', '$L1', 'parent')"
eq  "child cannot read flags" 0         authenticated $C1 "select count(*) from public.flags"
eq  "admin reads flags" 1               authenticated $ADM "select count(*) from public.flags"

# --- audit ---------------------------------------------------------------------
eq  "changes are audited" t             authenticated $ADM "select count(*) > 5 from public.audit_log"
bad "audit log cannot be edited"        service_role - "update public.audit_log set action='x'"
bad "parent cannot read audit log"      authenticated $P1 "select 1/(count(*)) from public.audit_log"

# --- delete my data cascades ---------------------------------------------------
ok  "deleting the user removes everything" service_role - "delete from auth.users where id='$P1'"
eq  "nothing left for P1" 0              service_role - "select count(*) from public.learners where account_id='$P1'"

echo "passed $pass, failed $fail"
[ $fail -eq 0 ]
