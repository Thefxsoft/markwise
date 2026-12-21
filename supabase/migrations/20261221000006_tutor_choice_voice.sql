-- Step 4: tutor characters, voices and names are data, so new ones need no code.

create table public.tutor_characters (
  code           text primary key check (code ~ '^[a-z0-9_]+$'),
  character_set  text not null,          -- matches stages.character_set
  name           text not null,
  look           jsonb not null,         -- drawing parameters: shape, colours, ears
  sort_order     smallint not null default 0,
  is_live        boolean not null default true
);

create table public.tutor_voices (
  code               text primary key check (code ~ '^[a-z0-9_]+$'),
  label              text not null,
  gender             text not null check (gender in ('female', 'male')),
  provider           text not null,
  provider_voice_id  text not null,
  speaking_rate      numeric(3, 2) not null default 1.0,
  sort_order         smallint not null default 0,
  is_live            boolean not null default true
);

create table public.tutor_names (
  name           text primary key check (char_length(name) between 2 and 20),
  character_set  text,                   -- null: offered to every stage
  sort_order     smallint not null default 0
);

alter table public.learners
  add constraint learners_tutor_character_fkey foreign key (tutor_character) references public.tutor_characters(code),
  add constraint learners_tutor_voice_fkey foreign key (tutor_voice) references public.tutor_voices(code),
  add constraint learners_tutor_name_fkey foreign key (tutor_name) references public.tutor_names(name) on update cascade;

alter table public.tutor_characters enable row level security;
alter table public.tutor_voices     enable row level security;
alter table public.tutor_names      enable row level security;
alter table public.tutor_characters force row level security;
alter table public.tutor_voices     force row level security;
alter table public.tutor_names      force row level security;

revoke all on public.tutor_characters, public.tutor_voices, public.tutor_names from anon, authenticated;
grant select on public.tutor_characters, public.tutor_names to authenticated;
grant select (code, label, gender, sort_order, is_live) on public.tutor_voices to authenticated;
grant insert, update, delete on public.tutor_characters, public.tutor_voices, public.tutor_names to authenticated;

create policy characters_read on public.tutor_characters for select to authenticated using (is_live or public.is_admin());
create policy voices_read     on public.tutor_voices     for select to authenticated using (is_live or public.is_admin());
create policy names_read      on public.tutor_names      for select to authenticated using (true);
create policy characters_admin on public.tutor_characters for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy voices_admin     on public.tutor_voices     for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy names_admin      on public.tutor_names      for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- A learner may only pick a character from their stage's set.
create or replace function public.check_tutor_character() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.tutor_character is not null and new.tutor_character is distinct from old.tutor_character
     and not exists (
       select 1 from public.tutor_characters c join public.stages s on s.character_set = c.character_set
        where c.code = new.tutor_character and s.code = new.stage_code and c.is_live) then
    raise exception 'That tutor is not available for this stage';
  end if;
  if new.tutor_name is not null and new.tutor_name is distinct from old.tutor_name
     and not exists (
       select 1 from public.tutor_names n join public.stages s on n.character_set is null or s.character_set = n.character_set
        where n.name = new.tutor_name and s.code = new.stage_code) then
    raise exception 'Pick a name from the list';
  end if;
  return new;
end $$;
create trigger learners_tutor_choice before update on public.learners
  for each row execute function public.check_tutor_character();

-- Seed: two sets of six. "friendly" for primary, "plain" for teens and adults.
insert into public.tutor_characters (code, character_set, name, look, sort_order) values
  ('owl',     'friendly', 'Owl',    '{"shape":"round","ears":"tufts","skin":"#B07A4F","accent":"#F3D9B1","eye":"#2B2118"}', 1),
  ('cat',     'friendly', 'Cat',    '{"shape":"round","ears":"pointed","skin":"#F2A65A","accent":"#FFE3C2","eye":"#2B2118"}', 2),
  ('bear',    'friendly', 'Bear',   '{"shape":"round","ears":"round","skin":"#8C6A4F","accent":"#D9BFA0","eye":"#1F1A17"}', 3),
  ('fox',     'friendly', 'Fox',    '{"shape":"round","ears":"tall","skin":"#E0703A","accent":"#FFF1E6","eye":"#1F1A17"}', 4),
  ('panda',   'friendly', 'Panda',  '{"shape":"round","ears":"round","skin":"#F4F4F4","accent":"#2E2E2E","eye":"#1A1A1A"}', 5),
  ('rabbit',  'friendly', 'Rabbit', '{"shape":"round","ears":"long","skin":"#C9C2D8","accent":"#F6E8EF","eye":"#2B2118"}', 6),
  ('circle',  'plain',    'Indigo', '{"shape":"circle","ears":"none","skin":"#4F46E5","accent":"#C7D2FE","eye":"#FFFFFF"}', 1),
  ('square',  'plain',    'Teal',   '{"shape":"square","ears":"none","skin":"#0F766E","accent":"#99F6E4","eye":"#FFFFFF"}', 2),
  ('hexagon', 'plain',    'Amber',  '{"shape":"hexagon","ears":"none","skin":"#B45309","accent":"#FDE68A","eye":"#FFFFFF"}', 3),
  ('drop',    'plain',    'Rose',   '{"shape":"drop","ears":"none","skin":"#BE123C","accent":"#FECDD3","eye":"#FFFFFF"}', 4),
  ('pill',    'plain',    'Slate',  '{"shape":"pill","ears":"none","skin":"#334155","accent":"#CBD5E1","eye":"#FFFFFF"}', 5),
  ('leaf',    'plain',    'Green',  '{"shape":"leaf","ears":"none","skin":"#15803D","accent":"#BBF7D0","eye":"#FFFFFF"}', 6);

-- Google Cloud British English voices. Swap provider_voice_id to change a voice.
insert into public.tutor_voices (code, label, gender, provider, provider_voice_id, sort_order) values
  ('female_1', 'Voice 1 (female)', 'female', 'google', 'en-GB-Neural2-A', 1),
  ('male_1',   'Voice 2 (male)',   'male',   'google', 'en-GB-Neural2-B', 2),
  ('female_2', 'Voice 3 (female)', 'female', 'google', 'en-GB-Neural2-C', 3),
  ('male_2',   'Voice 4 (male)',   'male',   'google', 'en-GB-Neural2-D', 4);

insert into public.tutor_names (name, character_set, sort_order) values
  ('Ada', null, 1), ('Alex', null, 2), ('Sam', null, 3), ('Robin', null, 4), ('Kit', null, 5), ('Jordan', null, 6),
  ('Pip', 'friendly', 7), ('Hoot', 'friendly', 8), ('Bramble', 'friendly', 9);
