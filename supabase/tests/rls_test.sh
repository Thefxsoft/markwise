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
bad "parent cannot change account kind" authenticated $P1 "update public.accounts set kind='adult' where id='$P1'"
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
ok  "child picks tutor"                 authenticated $C1 "update public.learners set tutor_character='circle', tutor_voice='female_1', tutor_name='Ada' where id='$L1'"
bad "GCSE child can't pick primary tutor" authenticated $C1 "update public.learners set tutor_character='owl' where id='$L1'"
bad "name must come from the list"      authenticated $C1 "update public.learners set tutor_name='Bob123' where id='$L1'"
bad "unknown voice rejected"            authenticated $C1 "update public.learners set tutor_voice='v9' where id='$L1'"
bad "child cannot read provider voice ids" authenticated $C1 "select provider_voice_id from public.tutor_voices"
eq  "child sees plain set only" 6       authenticated $C1 "select count(*) from public.tutor_characters c join public.stages s on s.character_set = c.character_set where s.code = 'gcse'"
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
bad "question cannot go live unchecked" service_role - "insert into public.questions (topic_id, stage_code, difficulty, body, answer, solution, marks, status) values ($TOPIC, 'gcse', 'easy', 'q', 'a', 's', 1, 'live')"
bad "author cannot check own question"  service_role - "insert into public.questions (topic_id, stage_code, difficulty, body, answer, solution, marks, status, author_id, checker_id, checked_at) values ($TOPIC, 'gcse', 'easy', 'q', 'a', 's', 1, 'live', '$ADM', '$ADM', now())"
ok  "import with second checker is live"  service_role - "insert into public.questions (topic_id, stage_code, difficulty, body, answer, solution, marks, status, author_id, checker_id, checked_at) values ($TOPIC, 'gcse', 'easy', 'q', 'a', 's', 1, 'live', '$P2', '$ADM', now())"
eq  "child cannot see questions" 0      authenticated $C1 "select count(*) from public.questions"
eq  "child sees live topic titles" 1    authenticated $C1 "select count(*) from public.topics"

# --- step 2: content review workflow ------------------------------------------
ADM2=99999999-9999-9999-9999-999999999999
$PSQL -qtA -v ON_ERROR_STOP=1 >/dev/null <<SQL
insert into auth.users (id, email) values ('$ADM2','admin2@example.com');
insert into public.admins (user_id) values ('$ADM2');
SQL
Q=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa
ok  "teacher drafts a question"          authenticated $ADM "insert into public.questions (id, topic_id, stage_code, difficulty, body, answer, solution, marks, status, author_id) values ('$Q', $TOPIC, 'gcse', 'medium', 'Order 3, 1, 2', '1, 2, 3', 'Smallest first', 1, 'live', '$ADM2')"
eq  "new content is a draft by its writer" "draft $ADM" authenticated $ADM "select status || ' ' || author_id from public.questions where id='$Q'"
bad "draft cannot jump to live"          authenticated $ADM2 "update public.questions set status='live' where id='$Q'"
ok  "author submits for review"          authenticated $ADM "update public.questions set status='in_review' where id='$Q'"
bad "author cannot approve own"          authenticated $ADM "update public.questions set status='live' where id='$Q'"
bad "cannot approve while editing"       authenticated $ADM2 "update public.questions set status='live', answer='3, 2, 1' where id='$Q'"
ok  "second teacher approves"            authenticated $ADM2 "update public.questions set status='live' where id='$Q'"
eq  "checker and time recorded" "live $ADM2 1" authenticated $ADM "select status || ' ' || checker_id || ' ' || (checked_at is not null)::int from public.questions where id='$Q'"
ok  "edit a live question"               authenticated $ADM "update public.questions set body='Put 3, 1, 2 in order' where id='$Q'"
eq  "edit sends it back to draft" "draft 1" authenticated $ADM "select status || ' ' || (checker_id is null)::int from public.questions where id='$Q'"
bad "author cannot be changed"           authenticated $ADM "update public.questions set author_id='$ADM2' where id='$Q'"
ok  "teacher drafts an explanation"      authenticated $ADM2 "insert into public.content_items (topic_id, stage_code, kind, body) values ($TOPIC, 'gcse', 'explanation_first', 'Compare digits from the left')"
ok  "submit explanation"                 authenticated $ADM2 "update public.content_items set status='in_review' where kind='explanation_first'"
ok  "other teacher approves explanation" authenticated $ADM "update public.content_items set status='live' where kind='explanation_first'"
ok  "retire it"                          authenticated $ADM "update public.content_items set status='retired' where kind='explanation_first'"
eq  "retired keeps checker" "$ADM"       authenticated $ADM "select checker_id from public.content_items where kind='explanation_first'"
ok  "second topic"                       authenticated $ADM "insert into public.topics (course_id, stage_code, spec_ref, title) values ($COURSE, 'gcse', 'N2', 'Fractions')"
ok  "N2 needs N1"                        authenticated $ADM "insert into public.topic_prerequisites select (select id from public.topics where spec_ref='N2'), $TOPIC"
bad "no circular prerequisites"          authenticated $ADM "insert into public.topic_prerequisites select $TOPIC, (select id from public.topics where spec_ref='N2')"
eq  "completeness view counts live" "1"  authenticated $ADM "select questions from public.topic_completeness where topic_id=$TOPIC"
eq  "child sees no content counts" "0"  authenticated $C1 "select coalesce(sum(questions),0) from public.topic_completeness"

# --- learning data (step 5) ----------------------------------------------------
ok  "server records a diagnostic" service_role - "insert into public.diagnostics (id, learner_id, enrolment_id, question_ids) select '99999999-9999-9999-9999-999999999999', '$L1', id, '{}' from public.enrolments where learner_id='$L1' limit 1"
ok  "server records an attempt"  service_role - "insert into public.question_attempts (learner_id, topic_id, diagnostic_id, source, outcome) values ('$L1', $TOPIC, '99999999-9999-9999-9999-999999999999', 'diagnostic', 'incorrect')"
eq  "child sees own attempts" 1         authenticated $C1 "select count(*) from public.question_attempts"
eq  "parent sees child's attempts" 1    authenticated $P1 "select count(*) from public.question_attempts"
eq  "other parent sees none" 0          authenticated $P2 "select count(*) from public.question_attempts"
bad "child cannot write attempts"       authenticated $C1 "insert into public.question_attempts (learner_id, topic_id, source, outcome) values ('$L1', $TOPIC, 'lesson', 'correct_no_hints')"
bad "child cannot fake diagnostic"      authenticated $C1 "update public.diagnostics set status='completed'"
bad "child cannot see quiz questions"   authenticated $C1 "select question_ids from public.diagnostics"
eq  "child sees own diagnostic" "in_progress" authenticated $C1 "select status from public.diagnostics"
bad "unknown outcome rejected"          service_role - "insert into public.question_attempts (learner_id, topic_id, source, outcome) values ('$L1', $TOPIC, 'lesson', 'lucky')"

# --- lessons, transcripts, flags ----------------------------------------------
ok  "server writes lesson"  service_role - "insert into public.lessons (id, learner_id, stage_code, status) values ('77777777-7777-7777-7777-777777777777', '$L1', 'gcse', 'completed'); insert into public.lesson_turns (lesson_id, seq, speaker, text) values ('77777777-7777-7777-7777-777777777777', 1, 'tutor', 'Hello')"
eq  "parent reads transcript" 1         authenticated $P1 "select count(*) from public.lesson_turns"
eq  "other parent cannot" 0             authenticated $P2 "select count(*) from public.lesson_turns"
bad "child cannot write transcript"     authenticated $C1 "insert into public.lesson_turns (lesson_id, seq, speaker, text) values ('77777777-7777-7777-7777-777777777777', 2, 'tutor', 'fake')"
eq  "parent reads transcript text" "Hello" authenticated $P1 "select text from public.lesson_turns"
bad "parent cannot read tutor replay data" authenticated $P1 "select provider_state from public.lesson_turns"
bad "child cannot read tool calls"      authenticated $C1 "select tool_calls from public.lesson_turns"
ok  "lesson can be stopped for safeguarding" service_role - "update public.lessons set status='stopped' where id='77777777-7777-7777-7777-777777777777'"
ok  "child reports a mistake"           authenticated $C1 "insert into public.flags (kind, learner_id, lesson_id, raised_by, reason) values ('mistake', '$L1', '77777777-7777-7777-7777-777777777777', 'learner', 'wrong answer')"
bad "child cannot raise safeguarding"   authenticated $C1 "insert into public.flags (kind, learner_id, raised_by) values ('safeguarding', '$L1', 'learner')"
bad "other parent cannot flag"          authenticated $P2 "insert into public.flags (kind, learner_id, raised_by) values ('mistake', '$L1', 'parent')"
eq  "child cannot read flags" 0         authenticated $C1 "select count(*) from public.flags"
eq  "admin reads flags" 1               authenticated $ADM "select count(*) from public.flags"

# --- review queues (step 8) --------------------------------------------------
eq  "mistake flag due in 2 working days" t service_role - "select due_at > created_at + interval '1 day' and extract(isodow from due_at at time zone 'Europe/London') < 6 from public.flags where kind='mistake'"
eq  "working days skip the weekend" "2030-01-07 09:00:00+00" service_role - "select public.add_working_days('2030-01-04 09:00+00', 1)"
eq  "safeguarding due next working day" "2030-01-07 10:00:00+00" service_role - "insert into public.flags (kind, learner_id, raised_by, created_at) values ('safeguarding', '$L1', 'moderation', '2030-01-05 10:00+00') returning due_at"
bad "flag cannot close without a note"  authenticated $ADM "update public.flags set status='resolved' where kind='mistake'"
eq  "closing stamps the review" t       authenticated $ADM "update public.flags set status='resolved', notes='Fixed the solution' where kind='mistake' returning reviewed_at is not null and reviewer_id='$ADM'"
eq  "parent cannot close a flag" 0      authenticated $P1 "with u as (update public.flags set status='dismissed', notes='x' where kind='safeguarding' returning 1) select count(*) from u"

# --- billing (step 9) ----------------------------------------------------------
ok  "server records a subscription"     service_role - "insert into public.subscriptions (account_id, plan, billing_interval, status, store, voice_minutes_allowed) values ('$P1', 'standard', 'month', 'trialing', 'app_store', 480)"
bad "one subscription row per account"  service_role - "insert into public.subscriptions (account_id, plan, billing_interval, status) values ('$P1', 'premium', 'month', 'active')"
eq  "parent reads own subscription" 1   authenticated $P1 "select count(*) from public.subscriptions"
eq  "other parent cannot" 0             authenticated $P2 "select count(*) from public.subscriptions"
eq  "child cannot read billing" 0       authenticated $C1 "select count(*) from public.subscriptions"
bad "parent cannot give themselves hours" authenticated $P1 "update public.subscriptions set voice_minutes_allowed=99999"
bad "parent cannot add a top-up"        authenticated $P1 "insert into public.voice_topups (account_id, minutes, store_transaction_id, purchased_at) values ('$P1', 300, 't1', now())"
ok  "server adds a top-up"              service_role - "insert into public.voice_topups (account_id, minutes, store_transaction_id, purchased_at) values ('$P1', 300, 't1', now())"
bad "top-up counted once"               service_role - "insert into public.voice_topups (account_id, minutes, store_transaction_id, purchased_at) values ('$P1', 300, 't1', now())"
eq  "voice used this month" 0           service_role - "select public.voice_seconds_this_month('$P1')"
bad "clients cannot call usage function" authenticated $P1 "select public.voice_seconds_this_month('$P1')"

# --- text reminders ------------------------------------------------------------
ok  "parent turns on texts"             authenticated $P1 "update public.accounts set sms_phone='+447700900123', sms_reminders=true where id='$P1'"
bad "texts need a UK mobile number"     authenticated $P1 "update public.accounts set sms_phone='12345' where id='$P1'"
bad "texts on without a number"         authenticated $P2 "update public.accounts set sms_reminders=true where id='$P2'"
eq  "cannot change another's number" 0  authenticated $P2 "with u as (update public.accounts set sms_phone='+447700900999' where id='$P1' returning 1) select count(*) from u"

# --- scheduling (step 6) -----------------------------------------------------
ok  "child registers a phone"           authenticated $C1 "insert into public.push_tokens (user_id, token, platform) values ('$C1', 'ExponentPushToken[c1]', 'ios')"
bad "cannot register a phone for others" authenticated $C1 "insert into public.push_tokens (user_id, token, platform) values ('$P1', 'ExponentPushToken[x]', 'ios')"
eq  "parent cannot see child's phones" 0 authenticated $P1 "select count(*) from public.push_tokens"
ok  "server books a lesson"             service_role - "insert into public.lessons (id, learner_id, stage_code, status, scheduled_for, duration_minutes) values ('aaaaaaaa-0000-0000-0000-000000000001', '$L1', 'gcse', 'missed', date_trunc('week', now() at time zone 'Europe/London') at time zone 'Europe/London' + interval '9 hours', 25)"
bad "cannot move to another week"       service_role - "insert into public.lessons (learner_id, stage_code, status, scheduled_for, rescheduled_from) values ('$L1', 'gcse', 'scheduled', now() + interval '8 days', 'aaaaaaaa-0000-0000-0000-000000000001')"
bad "cannot move into the past"         service_role - "insert into public.lessons (learner_id, stage_code, status, scheduled_for, rescheduled_from) values ('$L1', 'gcse', 'scheduled', now() - interval '1 hour', 'aaaaaaaa-0000-0000-0000-000000000001')"
bad "cannot move a lesson that wasn't missed" service_role - "insert into public.lessons (learner_id, stage_code, status, scheduled_for, rescheduled_from) values ('$L1', 'gcse', 'scheduled', now() + interval '1 hour', '77777777-7777-7777-7777-777777777777')"
ok  "booking twice in one slot is blocked" service_role - "insert into public.schedules (id, learner_id, day_of_week, start_time, duration_minutes) values ('bbbbbbbb-0000-0000-0000-000000000001', '$L1', 3, '17:00', 25); insert into public.lessons (learner_id, stage_code, schedule_id, scheduled_for) values ('$L1', 'gcse', 'bbbbbbbb-0000-0000-0000-000000000001', '2030-01-02 17:00+00')"
bad "second booking same slot"          service_role - "insert into public.lessons (learner_id, stage_code, schedule_id, scheduled_for) values ('$L1', 'gcse', 'bbbbbbbb-0000-0000-0000-000000000001', '2030-01-02 17:00+00')"

# --- audit ---------------------------------------------------------------------
eq  "changes are audited" t             authenticated $ADM "select count(*) > 5 from public.audit_log"
bad "audit log cannot be edited"        service_role - "update public.audit_log set action='x'"
bad "parent cannot read audit log"      authenticated $P1 "select 1/(count(*)) from public.audit_log"

# --- privacy (step 10) ---------------------------------------------------------
eq  "nobody due for deletion yet" 0      service_role - "select count(*) from public.accounts_due_for_deletion(100)"
eq  "ended 13 months ago is due" 1       service_role - "update public.subscriptions set status='canceled', current_period_end=now() - interval '13 months' where account_id='$P1'; select count(*) from public.accounts_due_for_deletion(100)"
bad "clients cannot list deletions"      authenticated $P1 "select * from public.accounts_due_for_deletion(1)"

# --- delete my data cascades ---------------------------------------------------
ok  "deleting the user removes everything" service_role - "delete from auth.users where id='$P1'"
eq  "nothing left for P1" 0              service_role - "select count(*) from public.learners where account_id='$P1'"
eq  "no lessons or reports left" 0       service_role - "select (select count(*) from public.lessons where learner_id='$L1') + (select count(*) from public.weekly_reports where learner_id='$L1') + (select count(*) from public.mastery where learner_id='$L1')"
eq  "safeguarding record kept, detached" "1 0" service_role - "select count(*) || ' ' || count(learner_id) from public.flags where kind='safeguarding'"
eq  "other flags removed" 0              service_role - "select count(*) from public.flags where kind <> 'safeguarding'"

echo "passed $pass, failed $fail"
[ $fail -eq 0 ]
