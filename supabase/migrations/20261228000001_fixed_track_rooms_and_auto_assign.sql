-- PustakFlow: fixed category-to-room catalog and atomic auto-assignment RPC.
-- Each adult track category (e.g. BCA Semester 1, BCA Semester 2) maps to exactly one room.
-- Changing track in Profile moves the member from their previous adult room to the new one.
-- Minor/school tracks remain strictly excluded (audience = 'adult_room' only).

create or replace function pf_private.is_verified_adult(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.room_eligibility e
    where e.user_id = p_uid
      and e.is_adult_verified = true
      and e.revoked_at is null
  );
$$;

revoke all on function pf_private.is_verified_adult(uuid) from public, anon;
grant execute on function pf_private.is_verified_adult(uuid) to authenticated;

create unique index if not exists rooms_track_key_unique_idx
  on public.rooms (track_key)
  where track_key is not null;

-- Archive old generic placeholder rooms so only the fixed category catalog stays active.
update public.rooms
set archived = true
where track_key in (
  'exam_aspirant',
  'independent_reader',
  'educator',
  'student:student_college:college_ug:ug_be_btech:branch_cse'
);

-- Seed fixed adult rooms idempotently (451 rooms).
insert into public.rooms (
  track_key, title, subject, semester, topic_summary,
  visibility, slow_mode_seconds, archived, audience, auto_join_eligible
)
values
  ('reader:topic_art_culture', 'Art and culture Readers', 'Art and culture', null, 'Shared reading room for art and culture books, passages, and notes.'),
  ('integrated:integrated_ba_bed', 'B.A. B.Ed', 'B.A. B.Ed', null, 'Shared room for B.A. B.Ed students. Discuss coursework and share notes or PDFs.'),
  ('college:ug_barch', 'B.Arch', 'B.Arch', null, 'Shared course room for B.Arch learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_semester_1', 'B.Arch · Semester 1', 'B.Arch', 1, 'Shared course room for B.Arch · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_semester_10', 'B.Arch · Semester 10', 'B.Arch', 10, 'Shared course room for B.Arch · Semester 10 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_semester_2', 'B.Arch · Semester 2', 'B.Arch', 2, 'Shared course room for B.Arch · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_semester_3', 'B.Arch · Semester 3', 'B.Arch', 3, 'Shared course room for B.Arch · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_semester_4', 'B.Arch · Semester 4', 'B.Arch', 4, 'Shared course room for B.Arch · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_semester_5', 'B.Arch · Semester 5', 'B.Arch', 5, 'Shared course room for B.Arch · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_semester_6', 'B.Arch · Semester 6', 'B.Arch', 6, 'Shared course room for B.Arch · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_semester_7', 'B.Arch · Semester 7', 'B.Arch', 7, 'Shared course room for B.Arch · Semester 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_semester_8', 'B.Arch · Semester 8', 'B.Arch', 8, 'Shared course room for B.Arch · Semester 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_semester_9', 'B.Arch · Semester 9', 'B.Arch', 9, 'Shared course room for B.Arch · Semester 9 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_year_1', 'B.Arch · Year 1', 'B.Arch', 1, 'Shared course room for B.Arch · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_year_10', 'B.Arch · Year 10', 'B.Arch', 10, 'Shared course room for B.Arch · Year 10 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_year_2', 'B.Arch · Year 2', 'B.Arch', 2, 'Shared course room for B.Arch · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_year_3', 'B.Arch · Year 3', 'B.Arch', 3, 'Shared course room for B.Arch · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_year_4', 'B.Arch · Year 4', 'B.Arch', 4, 'Shared course room for B.Arch · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_year_5', 'B.Arch · Year 5', 'B.Arch', 5, 'Shared course room for B.Arch · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_year_6', 'B.Arch · Year 6', 'B.Arch', 6, 'Shared course room for B.Arch · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_year_7', 'B.Arch · Year 7', 'B.Arch', 7, 'Shared course room for B.Arch · Year 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_year_8', 'B.Arch · Year 8', 'B.Arch', 8, 'Shared course room for B.Arch · Year 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_barch:term_year_9', 'B.Arch · Year 9', 'B.Arch', 9, 'Shared course room for B.Arch · Year 9 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom', 'B.Com', 'B.Com', null, 'Shared course room for B.Com learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom:term_semester_1', 'B.Com · Semester 1', 'B.Com', 1, 'Shared course room for B.Com · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom:term_semester_2', 'B.Com · Semester 2', 'B.Com', 2, 'Shared course room for B.Com · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom:term_semester_3', 'B.Com · Semester 3', 'B.Com', 3, 'Shared course room for B.Com · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom:term_semester_4', 'B.Com · Semester 4', 'B.Com', 4, 'Shared course room for B.Com · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom:term_semester_5', 'B.Com · Semester 5', 'B.Com', 5, 'Shared course room for B.Com · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom:term_semester_6', 'B.Com · Semester 6', 'B.Com', 6, 'Shared course room for B.Com · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom:term_year_1', 'B.Com · Year 1', 'B.Com', 1, 'Shared course room for B.Com · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom:term_year_2', 'B.Com · Year 2', 'B.Com', 2, 'Shared course room for B.Com · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom:term_year_3', 'B.Com · Year 3', 'B.Com', 3, 'Shared course room for B.Com · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom:term_year_4', 'B.Com · Year 4', 'B.Com', 4, 'Shared course room for B.Com · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom:term_year_5', 'B.Com · Year 5', 'B.Com', 5, 'Shared course room for B.Com · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bcom:term_year_6', 'B.Com · Year 6', 'B.Com', 6, 'Shared course room for B.Com · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('integrated:integrated_bcom_llb', 'B.Com LLB', 'B.Com LLB', null, 'Shared room for B.Com LLB students. Discuss coursework and share notes or PDFs.'),
  ('college:ug_bdes', 'B.Des', 'B.Des', null, 'Shared course room for B.Des learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_semester_1', 'B.Des · Semester 1', 'B.Des', 1, 'Shared course room for B.Des · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_semester_2', 'B.Des · Semester 2', 'B.Des', 2, 'Shared course room for B.Des · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_semester_3', 'B.Des · Semester 3', 'B.Des', 3, 'Shared course room for B.Des · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_semester_4', 'B.Des · Semester 4', 'B.Des', 4, 'Shared course room for B.Des · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_semester_5', 'B.Des · Semester 5', 'B.Des', 5, 'Shared course room for B.Des · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_semester_6', 'B.Des · Semester 6', 'B.Des', 6, 'Shared course room for B.Des · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_semester_7', 'B.Des · Semester 7', 'B.Des', 7, 'Shared course room for B.Des · Semester 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_semester_8', 'B.Des · Semester 8', 'B.Des', 8, 'Shared course room for B.Des · Semester 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_year_1', 'B.Des · Year 1', 'B.Des', 1, 'Shared course room for B.Des · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_year_2', 'B.Des · Year 2', 'B.Des', 2, 'Shared course room for B.Des · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_year_3', 'B.Des · Year 3', 'B.Des', 3, 'Shared course room for B.Des · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_year_4', 'B.Des · Year 4', 'B.Des', 4, 'Shared course room for B.Des · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_year_5', 'B.Des · Year 5', 'B.Des', 5, 'Shared course room for B.Des · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_year_6', 'B.Des · Year 6', 'B.Des', 6, 'Shared course room for B.Des · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_year_7', 'B.Des · Year 7', 'B.Des', 7, 'Shared course room for B.Des · Year 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bdes:term_year_8', 'B.Des · Year 8', 'B.Des', 8, 'Shared course room for B.Des · Year 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bed', 'B.Ed', 'B.Ed', null, 'Shared course room for B.Ed learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bed:term_year_1', 'B.Ed · Year 1', 'B.Ed', 1, 'Shared course room for B.Ed · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bed:term_year_2', 'B.Ed · Year 2', 'B.Ed', 2, 'Shared course room for B.Ed · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm', 'B.Pharm', 'B.Pharm', null, 'Shared course room for B.Pharm learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_semester_1', 'B.Pharm · Semester 1', 'B.Pharm', 1, 'Shared course room for B.Pharm · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_semester_2', 'B.Pharm · Semester 2', 'B.Pharm', 2, 'Shared course room for B.Pharm · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_semester_3', 'B.Pharm · Semester 3', 'B.Pharm', 3, 'Shared course room for B.Pharm · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_semester_4', 'B.Pharm · Semester 4', 'B.Pharm', 4, 'Shared course room for B.Pharm · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_semester_5', 'B.Pharm · Semester 5', 'B.Pharm', 5, 'Shared course room for B.Pharm · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_semester_6', 'B.Pharm · Semester 6', 'B.Pharm', 6, 'Shared course room for B.Pharm · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_semester_7', 'B.Pharm · Semester 7', 'B.Pharm', 7, 'Shared course room for B.Pharm · Semester 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_semester_8', 'B.Pharm · Semester 8', 'B.Pharm', 8, 'Shared course room for B.Pharm · Semester 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_year_1', 'B.Pharm · Year 1', 'B.Pharm', 1, 'Shared course room for B.Pharm · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_year_2', 'B.Pharm · Year 2', 'B.Pharm', 2, 'Shared course room for B.Pharm · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_year_3', 'B.Pharm · Year 3', 'B.Pharm', 3, 'Shared course room for B.Pharm · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_year_4', 'B.Pharm · Year 4', 'B.Pharm', 4, 'Shared course room for B.Pharm · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_year_5', 'B.Pharm · Year 5', 'B.Pharm', 5, 'Shared course room for B.Pharm · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_year_6', 'B.Pharm · Year 6', 'B.Pharm', 6, 'Shared course room for B.Pharm · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_year_7', 'B.Pharm · Year 7', 'B.Pharm', 7, 'Shared course room for B.Pharm · Year 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpharm:term_year_8', 'B.Pharm · Year 8', 'B.Pharm', 8, 'Shared course room for B.Pharm · Year 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc', 'B.Sc', 'B.Sc', null, 'Shared course room for B.Sc learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc:term_semester_1', 'B.Sc · Semester 1', 'B.Sc', 1, 'Shared course room for B.Sc · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc:term_semester_2', 'B.Sc · Semester 2', 'B.Sc', 2, 'Shared course room for B.Sc · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc:term_semester_3', 'B.Sc · Semester 3', 'B.Sc', 3, 'Shared course room for B.Sc · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc:term_semester_4', 'B.Sc · Semester 4', 'B.Sc', 4, 'Shared course room for B.Sc · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc:term_semester_5', 'B.Sc · Semester 5', 'B.Sc', 5, 'Shared course room for B.Sc · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc:term_semester_6', 'B.Sc · Semester 6', 'B.Sc', 6, 'Shared course room for B.Sc · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc:term_year_1', 'B.Sc · Year 1', 'B.Sc', 1, 'Shared course room for B.Sc · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc:term_year_2', 'B.Sc · Year 2', 'B.Sc', 2, 'Shared course room for B.Sc · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc:term_year_3', 'B.Sc · Year 3', 'B.Sc', 3, 'Shared course room for B.Sc · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc:term_year_4', 'B.Sc · Year 4', 'B.Sc', 4, 'Shared course room for B.Sc · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc:term_year_5', 'B.Sc · Year 5', 'B.Sc', 5, 'Shared course room for B.Sc · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc:term_year_6', 'B.Sc · Year 6', 'B.Sc', 6, 'Shared course room for B.Sc · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('integrated:integrated_bsc_msc', 'B.Sc + M.Sc', 'B.Sc + M.Sc', null, 'Shared room for B.Sc + M.Sc students. Discuss coursework and share notes or PDFs.'),
  ('college:ug_bsc_agri', 'B.Sc Agriculture', 'B.Sc Agriculture', null, 'Shared course room for B.Sc Agriculture learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_semester_1', 'B.Sc Agriculture · Semester 1', 'B.Sc Agriculture', 1, 'Shared course room for B.Sc Agriculture · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_semester_2', 'B.Sc Agriculture · Semester 2', 'B.Sc Agriculture', 2, 'Shared course room for B.Sc Agriculture · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_semester_3', 'B.Sc Agriculture · Semester 3', 'B.Sc Agriculture', 3, 'Shared course room for B.Sc Agriculture · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_semester_4', 'B.Sc Agriculture · Semester 4', 'B.Sc Agriculture', 4, 'Shared course room for B.Sc Agriculture · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_semester_5', 'B.Sc Agriculture · Semester 5', 'B.Sc Agriculture', 5, 'Shared course room for B.Sc Agriculture · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_semester_6', 'B.Sc Agriculture · Semester 6', 'B.Sc Agriculture', 6, 'Shared course room for B.Sc Agriculture · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_semester_7', 'B.Sc Agriculture · Semester 7', 'B.Sc Agriculture', 7, 'Shared course room for B.Sc Agriculture · Semester 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_semester_8', 'B.Sc Agriculture · Semester 8', 'B.Sc Agriculture', 8, 'Shared course room for B.Sc Agriculture · Semester 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_year_1', 'B.Sc Agriculture · Year 1', 'B.Sc Agriculture', 1, 'Shared course room for B.Sc Agriculture · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_year_2', 'B.Sc Agriculture · Year 2', 'B.Sc Agriculture', 2, 'Shared course room for B.Sc Agriculture · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_year_3', 'B.Sc Agriculture · Year 3', 'B.Sc Agriculture', 3, 'Shared course room for B.Sc Agriculture · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_year_4', 'B.Sc Agriculture · Year 4', 'B.Sc Agriculture', 4, 'Shared course room for B.Sc Agriculture · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_year_5', 'B.Sc Agriculture · Year 5', 'B.Sc Agriculture', 5, 'Shared course room for B.Sc Agriculture · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_year_6', 'B.Sc Agriculture · Year 6', 'B.Sc Agriculture', 6, 'Shared course room for B.Sc Agriculture · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_year_7', 'B.Sc Agriculture · Year 7', 'B.Sc Agriculture', 7, 'Shared course room for B.Sc Agriculture · Year 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsc_agri:term_year_8', 'B.Sc Agriculture · Year 8', 'B.Sc Agriculture', 8, 'Shared course room for B.Sc Agriculture · Year 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('integrated:integrated_bsc_bed', 'B.Sc B.Ed', 'B.Sc B.Ed', null, 'Shared room for B.Sc B.Ed students. Discuss coursework and share notes or PDFs.'),
  ('college:ug_bnursing', 'B.Sc Nursing', 'B.Sc Nursing', null, 'Shared course room for B.Sc Nursing learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bnursing:term_year_1', 'B.Sc Nursing · Year 1', 'B.Sc Nursing', 1, 'Shared course room for B.Sc Nursing · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bnursing:term_year_2', 'B.Sc Nursing · Year 2', 'B.Sc Nursing', 2, 'Shared course room for B.Sc Nursing · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bnursing:term_year_3', 'B.Sc Nursing · Year 3', 'B.Sc Nursing', 3, 'Shared course room for B.Sc Nursing · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bnursing:term_year_4', 'B.Sc Nursing · Year 4', 'B.Sc Nursing', 4, 'Shared course room for B.Sc Nursing · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('integrated:integrated_btech_mtech', 'B.Tech + M.Tech', 'B.Tech + M.Tech', null, 'Shared room for B.Tech + M.Tech students. Discuss coursework and share notes or PDFs.'),
  ('college:ug_bvoc', 'B.Voc', 'B.Voc', null, 'Shared course room for B.Voc learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bvoc:term_semester_1', 'B.Voc · Semester 1', 'B.Voc', 1, 'Shared course room for B.Voc · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bvoc:term_semester_2', 'B.Voc · Semester 2', 'B.Voc', 2, 'Shared course room for B.Voc · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bvoc:term_semester_3', 'B.Voc · Semester 3', 'B.Voc', 3, 'Shared course room for B.Voc · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bvoc:term_semester_4', 'B.Voc · Semester 4', 'B.Voc', 4, 'Shared course room for B.Voc · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bvoc:term_semester_5', 'B.Voc · Semester 5', 'B.Voc', 5, 'Shared course room for B.Voc · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bvoc:term_semester_6', 'B.Voc · Semester 6', 'B.Voc', 6, 'Shared course room for B.Voc · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bvoc:term_year_1', 'B.Voc · Year 1', 'B.Voc', 1, 'Shared course room for B.Voc · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bvoc:term_year_2', 'B.Voc · Year 2', 'B.Voc', 2, 'Shared course room for B.Voc · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bvoc:term_year_3', 'B.Voc · Year 3', 'B.Voc', 3, 'Shared course room for B.Voc · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bvoc:term_year_4', 'B.Voc · Year 4', 'B.Voc', 4, 'Shared course room for B.Voc · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bvoc:term_year_5', 'B.Voc · Year 5', 'B.Voc', 5, 'Shared course room for B.Voc · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bvoc:term_year_6', 'B.Voc · Year 6', 'B.Voc', 6, 'Shared course room for B.Voc · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba', 'BA', 'BA', null, 'Shared course room for BA learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba:term_semester_1', 'BA · Semester 1', 'BA', 1, 'Shared course room for BA · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba:term_semester_2', 'BA · Semester 2', 'BA', 2, 'Shared course room for BA · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba:term_semester_3', 'BA · Semester 3', 'BA', 3, 'Shared course room for BA · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba:term_semester_4', 'BA · Semester 4', 'BA', 4, 'Shared course room for BA · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba:term_semester_5', 'BA · Semester 5', 'BA', 5, 'Shared course room for BA · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba:term_semester_6', 'BA · Semester 6', 'BA', 6, 'Shared course room for BA · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba:term_year_1', 'BA · Year 1', 'BA', 1, 'Shared course room for BA · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba:term_year_2', 'BA · Year 2', 'BA', 2, 'Shared course room for BA · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba:term_year_3', 'BA · Year 3', 'BA', 3, 'Shared course room for BA · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba:term_year_4', 'BA · Year 4', 'BA', 4, 'Shared course room for BA · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba:term_year_5', 'BA · Year 5', 'BA', 5, 'Shared course room for BA · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_ba:term_year_6', 'BA · Year 6', 'BA', 6, 'Shared course room for BA · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('integrated:integrated_ba_llb', 'BA LLB', 'BA LLB', null, 'Shared room for BA LLB students. Discuss coursework and share notes or PDFs.'),
  ('exam:exam_family_banking', 'Banking Room', 'Banking', null, 'Shared study room for Banking aspirants. Share practice questions, strategies, and PDFs.'),
  ('college:ug_bba', 'BBA', 'BBA', null, 'Shared course room for BBA learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bba:term_semester_1', 'BBA · Semester 1', 'BBA', 1, 'Shared course room for BBA · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bba:term_semester_2', 'BBA · Semester 2', 'BBA', 2, 'Shared course room for BBA · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bba:term_semester_3', 'BBA · Semester 3', 'BBA', 3, 'Shared course room for BBA · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bba:term_semester_4', 'BBA · Semester 4', 'BBA', 4, 'Shared course room for BBA · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bba:term_semester_5', 'BBA · Semester 5', 'BBA', 5, 'Shared course room for BBA · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bba:term_semester_6', 'BBA · Semester 6', 'BBA', 6, 'Shared course room for BBA · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bba:term_year_1', 'BBA · Year 1', 'BBA', 1, 'Shared course room for BBA · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bba:term_year_2', 'BBA · Year 2', 'BBA', 2, 'Shared course room for BBA · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bba:term_year_3', 'BBA · Year 3', 'BBA', 3, 'Shared course room for BBA · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bba:term_year_4', 'BBA · Year 4', 'BBA', 4, 'Shared course room for BBA · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bba:term_year_5', 'BBA · Year 5', 'BBA', 5, 'Shared course room for BBA · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bba:term_year_6', 'BBA · Year 6', 'BBA', 6, 'Shared course room for BBA · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('integrated:integrated_bba_llb', 'BBA LLB', 'BBA LLB', null, 'Shared room for BBA LLB students. Discuss coursework and share notes or PDFs.'),
  ('college:ug_bca', 'BCA', 'BCA', null, 'Shared course room for BCA learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bca:term_semester_1', 'BCA · Semester 1', 'BCA', 1, 'Shared course room for BCA · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bca:term_semester_2', 'BCA · Semester 2', 'BCA', 2, 'Shared course room for BCA · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bca:term_semester_3', 'BCA · Semester 3', 'BCA', 3, 'Shared course room for BCA · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bca:term_semester_4', 'BCA · Semester 4', 'BCA', 4, 'Shared course room for BCA · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bca:term_semester_5', 'BCA · Semester 5', 'BCA', 5, 'Shared course room for BCA · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bca:term_semester_6', 'BCA · Semester 6', 'BCA', 6, 'Shared course room for BCA · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bca:term_year_1', 'BCA · Year 1', 'BCA', 1, 'Shared course room for BCA · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bca:term_year_2', 'BCA · Year 2', 'BCA', 2, 'Shared course room for BCA · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bca:term_year_3', 'BCA · Year 3', 'BCA', 3, 'Shared course room for BCA · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bca:term_year_4', 'BCA · Year 4', 'BCA', 4, 'Shared course room for BCA · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bca:term_year_5', 'BCA · Year 5', 'BCA', 5, 'Shared course room for BCA · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bca:term_year_6', 'BCA · Year 6', 'BCA', 6, 'Shared course room for BCA · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech', 'BE / B.Tech', 'BE / B.Tech', null, 'Shared course room for BE / B.Tech learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_semester_1', 'BE / B.Tech · Semester 1', 'BE / B.Tech', 1, 'Shared course room for BE / B.Tech · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_semester_2', 'BE / B.Tech · Semester 2', 'BE / B.Tech', 2, 'Shared course room for BE / B.Tech · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_semester_3', 'BE / B.Tech · Semester 3', 'BE / B.Tech', 3, 'Shared course room for BE / B.Tech · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_semester_4', 'BE / B.Tech · Semester 4', 'BE / B.Tech', 4, 'Shared course room for BE / B.Tech · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_semester_5', 'BE / B.Tech · Semester 5', 'BE / B.Tech', 5, 'Shared course room for BE / B.Tech · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_semester_6', 'BE / B.Tech · Semester 6', 'BE / B.Tech', 6, 'Shared course room for BE / B.Tech · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_semester_7', 'BE / B.Tech · Semester 7', 'BE / B.Tech', 7, 'Shared course room for BE / B.Tech · Semester 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_semester_8', 'BE / B.Tech · Semester 8', 'BE / B.Tech', 8, 'Shared course room for BE / B.Tech · Semester 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_year_1', 'BE / B.Tech · Year 1', 'BE / B.Tech', 1, 'Shared course room for BE / B.Tech · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_year_2', 'BE / B.Tech · Year 2', 'BE / B.Tech', 2, 'Shared course room for BE / B.Tech · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_year_3', 'BE / B.Tech · Year 3', 'BE / B.Tech', 3, 'Shared course room for BE / B.Tech · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_year_4', 'BE / B.Tech · Year 4', 'BE / B.Tech', 4, 'Shared course room for BE / B.Tech · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_year_5', 'BE / B.Tech · Year 5', 'BE / B.Tech', 5, 'Shared course room for BE / B.Tech · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_year_6', 'BE / B.Tech · Year 6', 'BE / B.Tech', 6, 'Shared course room for BE / B.Tech · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_year_7', 'BE / B.Tech · Year 7', 'BE / B.Tech', 7, 'Shared course room for BE / B.Tech · Year 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_be_btech:term_year_8', 'BE / B.Tech · Year 8', 'BE / B.Tech', 8, 'Shared course room for BE / B.Tech · Year 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm', 'BHM', 'BHM', null, 'Shared course room for BHM learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_semester_1', 'BHM · Semester 1', 'BHM', 1, 'Shared course room for BHM · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_semester_2', 'BHM · Semester 2', 'BHM', 2, 'Shared course room for BHM · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_semester_3', 'BHM · Semester 3', 'BHM', 3, 'Shared course room for BHM · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_semester_4', 'BHM · Semester 4', 'BHM', 4, 'Shared course room for BHM · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_semester_5', 'BHM · Semester 5', 'BHM', 5, 'Shared course room for BHM · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_semester_6', 'BHM · Semester 6', 'BHM', 6, 'Shared course room for BHM · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_semester_7', 'BHM · Semester 7', 'BHM', 7, 'Shared course room for BHM · Semester 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_semester_8', 'BHM · Semester 8', 'BHM', 8, 'Shared course room for BHM · Semester 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_year_1', 'BHM · Year 1', 'BHM', 1, 'Shared course room for BHM · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_year_2', 'BHM · Year 2', 'BHM', 2, 'Shared course room for BHM · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_year_3', 'BHM · Year 3', 'BHM', 3, 'Shared course room for BHM · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_year_4', 'BHM · Year 4', 'BHM', 4, 'Shared course room for BHM · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_year_5', 'BHM · Year 5', 'BHM', 5, 'Shared course room for BHM · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_year_6', 'BHM · Year 6', 'BHM', 6, 'Shared course room for BHM · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_year_7', 'BHM · Year 7', 'BHM', 7, 'Shared course room for BHM · Year 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bhm:term_year_8', 'BHM · Year 8', 'BHM', 8, 'Shared course room for BHM · Year 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('club:club_genre_biography', 'Biography Book Club', 'Biography', null, 'Shared book club for biography readers. Mark spoilers clearly.'),
  ('college:ug_bpt', 'BPT', 'BPT', null, 'Shared course room for BPT learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_semester_1', 'BPT · Semester 1', 'BPT', 1, 'Shared course room for BPT · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_semester_2', 'BPT · Semester 2', 'BPT', 2, 'Shared course room for BPT · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_semester_3', 'BPT · Semester 3', 'BPT', 3, 'Shared course room for BPT · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_semester_4', 'BPT · Semester 4', 'BPT', 4, 'Shared course room for BPT · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_semester_5', 'BPT · Semester 5', 'BPT', 5, 'Shared course room for BPT · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_semester_6', 'BPT · Semester 6', 'BPT', 6, 'Shared course room for BPT · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_semester_7', 'BPT · Semester 7', 'BPT', 7, 'Shared course room for BPT · Semester 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_semester_8', 'BPT · Semester 8', 'BPT', 8, 'Shared course room for BPT · Semester 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_year_1', 'BPT · Year 1', 'BPT', 1, 'Shared course room for BPT · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_year_2', 'BPT · Year 2', 'BPT', 2, 'Shared course room for BPT · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_year_3', 'BPT · Year 3', 'BPT', 3, 'Shared course room for BPT · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_year_4', 'BPT · Year 4', 'BPT', 4, 'Shared course room for BPT · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_year_5', 'BPT · Year 5', 'BPT', 5, 'Shared course room for BPT · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_year_6', 'BPT · Year 6', 'BPT', 6, 'Shared course room for BPT · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_year_7', 'BPT · Year 7', 'BPT', 7, 'Shared course room for BPT · Year 7 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bpt:term_year_8', 'BPT · Year 8', 'BPT', 8, 'Shared course room for BPT · Year 8 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('integrated:integrated_bs_ms', 'BS + MS', 'BS + MS', null, 'Shared room for BS + MS students. Discuss coursework and share notes or PDFs.'),
  ('college:ug_bsw', 'BSW', 'BSW', null, 'Shared course room for BSW learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsw:term_semester_1', 'BSW · Semester 1', 'BSW', 1, 'Shared course room for BSW · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsw:term_semester_2', 'BSW · Semester 2', 'BSW', 2, 'Shared course room for BSW · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsw:term_semester_3', 'BSW · Semester 3', 'BSW', 3, 'Shared course room for BSW · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsw:term_semester_4', 'BSW · Semester 4', 'BSW', 4, 'Shared course room for BSW · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsw:term_semester_5', 'BSW · Semester 5', 'BSW', 5, 'Shared course room for BSW · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsw:term_semester_6', 'BSW · Semester 6', 'BSW', 6, 'Shared course room for BSW · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsw:term_year_1', 'BSW · Year 1', 'BSW', 1, 'Shared course room for BSW · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsw:term_year_2', 'BSW · Year 2', 'BSW', 2, 'Shared course room for BSW · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsw:term_year_3', 'BSW · Year 3', 'BSW', 3, 'Shared course room for BSW · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsw:term_year_4', 'BSW · Year 4', 'BSW', 4, 'Shared course room for BSW · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsw:term_year_5', 'BSW · Year 5', 'BSW', 5, 'Shared course room for BSW · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_bsw:term_year_6', 'BSW · Year 6', 'BSW', 6, 'Shared course room for BSW · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('reader:topic_business', 'Business Readers', 'Business', null, 'Shared reading room for business books, passages, and notes.'),
  ('exam:exam_family_civil', 'Civil services Room', 'Civil services', null, 'Shared study room for Civil services aspirants. Share practice questions, strategies, and PDFs.'),
  ('exam:exam_family_defence', 'Defence Room', 'Defence', null, 'Shared study room for Defence aspirants. Share practice questions, strategies, and PDFs.'),
  ('exam:exam_family_design', 'Design entrance Room', 'Design entrance', null, 'Shared study room for Design entrance aspirants. Share practice questions, strategies, and PDFs.'),
  ('work:work_design', 'Design Professionals', 'Design', null, 'Shared room for design professionals learning and sharing resources.'),
  ('educator:educator_early_childhood', 'Early childhood Educators', 'Early childhood', null, 'Shared room for early childhood educators exchanging lesson plans and study guides.'),
  ('work:work_education', 'Education Professionals', 'Education', null, 'Shared room for education professionals learning and sharing resources.'),
  ('educator:educator_other', 'Educators Room', 'General', null, 'Shared room for general educators exchanging lesson plans and study guides.'),
  ('exam:exam_family_engineering', 'Engineering entrance Room', 'Engineering entrance', null, 'Shared study room for Engineering entrance aspirants. Share practice questions, strategies, and PDFs.'),
  ('reader:topic_environment', 'Environment Readers', 'Environment', null, 'Shared reading room for environment books, passages, and notes.'),
  ('club:club_genre_fantasy', 'Fantasy Book Club', 'Fantasy', null, 'Shared book club for fantasy readers. Mark spoilers clearly.'),
  ('club:club_genre_fiction', 'Fiction Book Club', 'Fiction', null, 'Shared book club for fiction readers. Mark spoilers clearly.'),
  ('reader:topic_fiction', 'Fiction Readers', 'Fiction', null, 'Shared reading room for fiction books, passages, and notes.'),
  ('work:work_finance', 'Finance Professionals', 'Finance', null, 'Shared room for finance professionals learning and sharing resources.'),
  ('club:club_genre_other', 'General Book Club', 'General', null, 'Shared book club for general readers. Mark spoilers clearly.'),
  ('diploma:diploma_other', 'General College', 'General College', null, 'Shared room for General College learners. Discuss coursework and share notes or PDFs.'),
  ('integrated:integrated_other', 'General College', 'General College', null, 'Shared room for General College students. Discuss coursework and share notes or PDFs.'),
  ('exam:exam_family_other', 'General Exam Prep', 'General Exam Prep', null, 'Shared study room for General Exam Prep aspirants. Share practice questions, strategies, and PDFs.'),
  ('general:study_lounge', 'General Study Lounge', 'General', null, 'General study room for verified adult PustakFlow learners.'),
  ('reader:topic_health', 'Health Readers', 'Health', null, 'Shared reading room for health books, passages, and notes.'),
  ('work:work_healthcare', 'Healthcare Professionals', 'Healthcare', null, 'Shared room for healthcare professionals learning and sharing resources.'),
  ('educator:educator_higher_education', 'Higher education Educators', 'Higher education', null, 'Shared room for higher education educators exchanging lesson plans and study guides.'),
  ('club:club_genre_history', 'History Book Club', 'History', null, 'Shared book club for history readers. Mark spoilers clearly.'),
  ('reader:topic_history', 'History Readers', 'History', null, 'Shared reading room for history books, passages, and notes.'),
  ('reader:topic_other', 'Independent Readers', 'General', null, 'Shared reading room for general books, passages, and notes.'),
  ('iti:term_semester_1', 'ITI · Semester 1', 'ITI', 1, 'Shared room for ITI · Semester 1 learners. Discuss trade concepts and share study PDFs.'),
  ('iti:term_semester_2', 'ITI · Semester 2', 'ITI', 2, 'Shared room for ITI · Semester 2 learners. Discuss trade concepts and share study PDFs.'),
  ('iti:term_semester_3', 'ITI · Semester 3', 'ITI', 3, 'Shared room for ITI · Semester 3 learners. Discuss trade concepts and share study PDFs.'),
  ('iti:term_semester_4', 'ITI · Semester 4', 'ITI', 4, 'Shared room for ITI · Semester 4 learners. Discuss trade concepts and share study PDFs.'),
  ('iti:general', 'ITI Study Room', 'ITI', null, 'Shared room for ITI Study Room learners. Discuss trade concepts and share study PDFs.'),
  ('reader:topic_language_learning', 'Language learning Readers', 'Language learning', null, 'Shared reading room for language learning books, passages, and notes.'),
  ('exam:exam_family_law', 'Law entrance Room', 'Law entrance', null, 'Shared study room for Law entrance aspirants. Share practice questions, strategies, and PDFs.'),
  ('work:work_law', 'Law Professionals', 'Law', null, 'Shared room for law professionals learning and sharing resources.'),
  ('college:ug_llb', 'LLB', 'LLB', null, 'Shared course room for LLB learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_llb:term_semester_1', 'LLB · Semester 1', 'LLB', 1, 'Shared course room for LLB · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_llb:term_semester_2', 'LLB · Semester 2', 'LLB', 2, 'Shared course room for LLB · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_llb:term_semester_3', 'LLB · Semester 3', 'LLB', 3, 'Shared course room for LLB · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_llb:term_semester_4', 'LLB · Semester 4', 'LLB', 4, 'Shared course room for LLB · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_llb:term_semester_5', 'LLB · Semester 5', 'LLB', 5, 'Shared course room for LLB · Semester 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_llb:term_semester_6', 'LLB · Semester 6', 'LLB', 6, 'Shared course room for LLB · Semester 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_llb:term_year_1', 'LLB · Year 1', 'LLB', 1, 'Shared course room for LLB · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_llb:term_year_2', 'LLB · Year 2', 'LLB', 2, 'Shared course room for LLB · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_llb:term_year_3', 'LLB · Year 3', 'LLB', 3, 'Shared course room for LLB · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_llb:term_year_4', 'LLB · Year 4', 'LLB', 4, 'Shared course room for LLB · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_llb:term_year_5', 'LLB · Year 5', 'LLB', 5, 'Shared course room for LLB · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_llb:term_year_6', 'LLB · Year 6', 'LLB', 6, 'Shared course room for LLB · Year 6 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_llm', 'LLM', 'LLM', null, 'Shared course room for LLM learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_llm:term_semester_1', 'LLM · Semester 1', 'LLM', 1, 'Shared course room for LLM · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_llm:term_semester_2', 'LLM · Semester 2', 'LLM', 2, 'Shared course room for LLM · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_llm:term_semester_3', 'LLM · Semester 3', 'LLM', 3, 'Shared course room for LLM · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_llm:term_semester_4', 'LLM · Semester 4', 'LLM', 4, 'Shared course room for LLM · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_llm:term_year_1', 'LLM · Year 1', 'LLM', 1, 'Shared course room for LLM · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_llm:term_year_2', 'LLM · Year 2', 'LLM', 2, 'Shared course room for LLM · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_llm:term_year_3', 'LLM · Year 3', 'LLM', 3, 'Shared course room for LLM · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_llm:term_year_4', 'LLM · Year 4', 'LLM', 4, 'Shared course room for LLM · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_march', 'M.Arch', 'M.Arch', null, 'Shared course room for M.Arch learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_march:term_semester_1', 'M.Arch · Semester 1', 'M.Arch', 1, 'Shared course room for M.Arch · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_march:term_semester_2', 'M.Arch · Semester 2', 'M.Arch', 2, 'Shared course room for M.Arch · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_march:term_semester_3', 'M.Arch · Semester 3', 'M.Arch', 3, 'Shared course room for M.Arch · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_march:term_semester_4', 'M.Arch · Semester 4', 'M.Arch', 4, 'Shared course room for M.Arch · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_march:term_year_1', 'M.Arch · Year 1', 'M.Arch', 1, 'Shared course room for M.Arch · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_march:term_year_2', 'M.Arch · Year 2', 'M.Arch', 2, 'Shared course room for M.Arch · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_march:term_year_3', 'M.Arch · Year 3', 'M.Arch', 3, 'Shared course room for M.Arch · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_march:term_year_4', 'M.Arch · Year 4', 'M.Arch', 4, 'Shared course room for M.Arch · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mcom', 'M.Com', 'M.Com', null, 'Shared course room for M.Com learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mcom:term_semester_1', 'M.Com · Semester 1', 'M.Com', 1, 'Shared course room for M.Com · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mcom:term_semester_2', 'M.Com · Semester 2', 'M.Com', 2, 'Shared course room for M.Com · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mcom:term_semester_3', 'M.Com · Semester 3', 'M.Com', 3, 'Shared course room for M.Com · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mcom:term_semester_4', 'M.Com · Semester 4', 'M.Com', 4, 'Shared course room for M.Com · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mcom:term_year_1', 'M.Com · Year 1', 'M.Com', 1, 'Shared course room for M.Com · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mcom:term_year_2', 'M.Com · Year 2', 'M.Com', 2, 'Shared course room for M.Com · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mcom:term_year_3', 'M.Com · Year 3', 'M.Com', 3, 'Shared course room for M.Com · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mcom:term_year_4', 'M.Com · Year 4', 'M.Com', 4, 'Shared course room for M.Com · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_med', 'M.Ed', 'M.Ed', null, 'Shared course room for M.Ed learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_med:term_semester_1', 'M.Ed · Semester 1', 'M.Ed', 1, 'Shared course room for M.Ed · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_med:term_semester_2', 'M.Ed · Semester 2', 'M.Ed', 2, 'Shared course room for M.Ed · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_med:term_semester_3', 'M.Ed · Semester 3', 'M.Ed', 3, 'Shared course room for M.Ed · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_med:term_semester_4', 'M.Ed · Semester 4', 'M.Ed', 4, 'Shared course room for M.Ed · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_med:term_year_1', 'M.Ed · Year 1', 'M.Ed', 1, 'Shared course room for M.Ed · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_med:term_year_2', 'M.Ed · Year 2', 'M.Ed', 2, 'Shared course room for M.Ed · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_med:term_year_3', 'M.Ed · Year 3', 'M.Ed', 3, 'Shared course room for M.Ed · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_med:term_year_4', 'M.Ed · Year 4', 'M.Ed', 4, 'Shared course room for M.Ed · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mped', 'M.P.Ed', 'M.P.Ed', null, 'Shared course room for M.P.Ed learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mped:term_semester_1', 'M.P.Ed · Semester 1', 'M.P.Ed', 1, 'Shared course room for M.P.Ed · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mped:term_semester_2', 'M.P.Ed · Semester 2', 'M.P.Ed', 2, 'Shared course room for M.P.Ed · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mped:term_semester_3', 'M.P.Ed · Semester 3', 'M.P.Ed', 3, 'Shared course room for M.P.Ed · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mped:term_semester_4', 'M.P.Ed · Semester 4', 'M.P.Ed', 4, 'Shared course room for M.P.Ed · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mped:term_year_1', 'M.P.Ed · Year 1', 'M.P.Ed', 1, 'Shared course room for M.P.Ed · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mped:term_year_2', 'M.P.Ed · Year 2', 'M.P.Ed', 2, 'Shared course room for M.P.Ed · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mped:term_year_3', 'M.P.Ed · Year 3', 'M.P.Ed', 3, 'Shared course room for M.P.Ed · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mped:term_year_4', 'M.P.Ed · Year 4', 'M.P.Ed', 4, 'Shared course room for M.P.Ed · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mpharm', 'M.Pharm', 'M.Pharm', null, 'Shared course room for M.Pharm learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mpharm:term_semester_1', 'M.Pharm · Semester 1', 'M.Pharm', 1, 'Shared course room for M.Pharm · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mpharm:term_semester_2', 'M.Pharm · Semester 2', 'M.Pharm', 2, 'Shared course room for M.Pharm · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mpharm:term_semester_3', 'M.Pharm · Semester 3', 'M.Pharm', 3, 'Shared course room for M.Pharm · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mpharm:term_semester_4', 'M.Pharm · Semester 4', 'M.Pharm', 4, 'Shared course room for M.Pharm · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mpharm:term_year_1', 'M.Pharm · Year 1', 'M.Pharm', 1, 'Shared course room for M.Pharm · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mpharm:term_year_2', 'M.Pharm · Year 2', 'M.Pharm', 2, 'Shared course room for M.Pharm · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mpharm:term_year_3', 'M.Pharm · Year 3', 'M.Pharm', 3, 'Shared course room for M.Pharm · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mpharm:term_year_4', 'M.Pharm · Year 4', 'M.Pharm', 4, 'Shared course room for M.Pharm · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msc', 'M.Sc', 'M.Sc', null, 'Shared course room for M.Sc learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msc:term_semester_1', 'M.Sc · Semester 1', 'M.Sc', 1, 'Shared course room for M.Sc · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msc:term_semester_2', 'M.Sc · Semester 2', 'M.Sc', 2, 'Shared course room for M.Sc · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msc:term_semester_3', 'M.Sc · Semester 3', 'M.Sc', 3, 'Shared course room for M.Sc · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msc:term_semester_4', 'M.Sc · Semester 4', 'M.Sc', 4, 'Shared course room for M.Sc · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msc:term_year_1', 'M.Sc · Year 1', 'M.Sc', 1, 'Shared course room for M.Sc · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msc:term_year_2', 'M.Sc · Year 2', 'M.Sc', 2, 'Shared course room for M.Sc · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msc:term_year_3', 'M.Sc · Year 3', 'M.Sc', 3, 'Shared course room for M.Sc · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msc:term_year_4', 'M.Sc · Year 4', 'M.Sc', 4, 'Shared course room for M.Sc · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_ma', 'MA', 'MA', null, 'Shared course room for MA learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_ma:term_semester_1', 'MA · Semester 1', 'MA', 1, 'Shared course room for MA · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_ma:term_semester_2', 'MA · Semester 2', 'MA', 2, 'Shared course room for MA · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_ma:term_semester_3', 'MA · Semester 3', 'MA', 3, 'Shared course room for MA · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_ma:term_semester_4', 'MA · Semester 4', 'MA', 4, 'Shared course room for MA · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_ma:term_year_1', 'MA · Year 1', 'MA', 1, 'Shared course room for MA · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_ma:term_year_2', 'MA · Year 2', 'MA', 2, 'Shared course room for MA · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_ma:term_year_3', 'MA · Year 3', 'MA', 3, 'Shared course room for MA · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_ma:term_year_4', 'MA · Year 4', 'MA', 4, 'Shared course room for MA · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('exam:exam_family_management', 'Management entrance Room', 'Management entrance', null, 'Shared study room for Management entrance aspirants. Share practice questions, strategies, and PDFs.'),
  ('work:work_management', 'Management Professionals', 'Management', null, 'Shared room for management professionals learning and sharing resources.'),
  ('college:pg_mba', 'MBA', 'MBA', null, 'Shared course room for MBA learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mba:term_semester_1', 'MBA · Semester 1', 'MBA', 1, 'Shared course room for MBA · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mba:term_semester_2', 'MBA · Semester 2', 'MBA', 2, 'Shared course room for MBA · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mba:term_semester_3', 'MBA · Semester 3', 'MBA', 3, 'Shared course room for MBA · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mba:term_semester_4', 'MBA · Semester 4', 'MBA', 4, 'Shared course room for MBA · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mba:term_year_1', 'MBA · Year 1', 'MBA', 1, 'Shared course room for MBA · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mba:term_year_2', 'MBA · Year 2', 'MBA', 2, 'Shared course room for MBA · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mba:term_year_3', 'MBA · Year 3', 'MBA', 3, 'Shared course room for MBA · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mba:term_year_4', 'MBA · Year 4', 'MBA', 4, 'Shared course room for MBA · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_mbbs', 'MBBS', 'MBBS', null, 'Shared course room for MBBS learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_mbbs:term_year_1', 'MBBS · Year 1', 'MBBS', 1, 'Shared course room for MBBS · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_mbbs:term_year_2', 'MBBS · Year 2', 'MBBS', 2, 'Shared course room for MBBS · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_mbbs:term_year_3', 'MBBS · Year 3', 'MBBS', 3, 'Shared course room for MBBS · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_mbbs:term_year_4', 'MBBS · Year 4', 'MBBS', 4, 'Shared course room for MBBS · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:ug_mbbs:term_year_5', 'MBBS · Year 5', 'MBBS', 5, 'Shared course room for MBBS · Year 5 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mca', 'MCA', 'MCA', null, 'Shared course room for MCA learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mca:term_semester_1', 'MCA · Semester 1', 'MCA', 1, 'Shared course room for MCA · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mca:term_semester_2', 'MCA · Semester 2', 'MCA', 2, 'Shared course room for MCA · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mca:term_semester_3', 'MCA · Semester 3', 'MCA', 3, 'Shared course room for MCA · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mca:term_semester_4', 'MCA · Semester 4', 'MCA', 4, 'Shared course room for MCA · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mca:term_year_1', 'MCA · Year 1', 'MCA', 1, 'Shared course room for MCA · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mca:term_year_2', 'MCA · Year 2', 'MCA', 2, 'Shared course room for MCA · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mca:term_year_3', 'MCA · Year 3', 'MCA', 3, 'Shared course room for MCA · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mca:term_year_4', 'MCA · Year 4', 'MCA', 4, 'Shared course room for MCA · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_md_ms', 'MD / MS', 'MD / MS', null, 'Shared course room for MD / MS learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_md_ms:term_year_1', 'MD / MS · Year 1', 'MD / MS', 1, 'Shared course room for MD / MS · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_md_ms:term_year_2', 'MD / MS · Year 2', 'MD / MS', 2, 'Shared course room for MD / MS · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_md_ms:term_year_3', 'MD / MS · Year 3', 'MD / MS', 3, 'Shared course room for MD / MS · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_me_mtech', 'ME / M.Tech', 'ME / M.Tech', null, 'Shared course room for ME / M.Tech learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_me_mtech:term_semester_1', 'ME / M.Tech · Semester 1', 'ME / M.Tech', 1, 'Shared course room for ME / M.Tech · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_me_mtech:term_semester_2', 'ME / M.Tech · Semester 2', 'ME / M.Tech', 2, 'Shared course room for ME / M.Tech · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_me_mtech:term_semester_3', 'ME / M.Tech · Semester 3', 'ME / M.Tech', 3, 'Shared course room for ME / M.Tech · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_me_mtech:term_semester_4', 'ME / M.Tech · Semester 4', 'ME / M.Tech', 4, 'Shared course room for ME / M.Tech · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_me_mtech:term_year_1', 'ME / M.Tech · Year 1', 'ME / M.Tech', 1, 'Shared course room for ME / M.Tech · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_me_mtech:term_year_2', 'ME / M.Tech · Year 2', 'ME / M.Tech', 2, 'Shared course room for ME / M.Tech · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_me_mtech:term_year_3', 'ME / M.Tech · Year 3', 'ME / M.Tech', 3, 'Shared course room for ME / M.Tech · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_me_mtech:term_year_4', 'ME / M.Tech · Year 4', 'ME / M.Tech', 4, 'Shared course room for ME / M.Tech · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('exam:exam_family_medical', 'Medical entrance Room', 'Medical entrance', null, 'Shared study room for Medical entrance aspirants. Share practice questions, strategies, and PDFs.'),
  ('college:pg_mha', 'MHA', 'MHA', null, 'Shared course room for MHA learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mha:term_semester_1', 'MHA · Semester 1', 'MHA', 1, 'Shared course room for MHA · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mha:term_semester_2', 'MHA · Semester 2', 'MHA', 2, 'Shared course room for MHA · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mha:term_semester_3', 'MHA · Semester 3', 'MHA', 3, 'Shared course room for MHA · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mha:term_semester_4', 'MHA · Semester 4', 'MHA', 4, 'Shared course room for MHA · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mha:term_year_1', 'MHA · Year 1', 'MHA', 1, 'Shared course room for MHA · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mha:term_year_2', 'MHA · Year 2', 'MHA', 2, 'Shared course room for MHA · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mha:term_year_3', 'MHA · Year 3', 'MHA', 3, 'Shared course room for MHA · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_mha:term_year_4', 'MHA · Year 4', 'MHA', 4, 'Shared course room for MHA · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msw', 'MSW', 'MSW', null, 'Shared course room for MSW learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msw:term_semester_1', 'MSW · Semester 1', 'MSW', 1, 'Shared course room for MSW · Semester 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msw:term_semester_2', 'MSW · Semester 2', 'MSW', 2, 'Shared course room for MSW · Semester 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msw:term_semester_3', 'MSW · Semester 3', 'MSW', 3, 'Shared course room for MSW · Semester 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msw:term_semester_4', 'MSW · Semester 4', 'MSW', 4, 'Shared course room for MSW · Semester 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msw:term_year_1', 'MSW · Year 1', 'MSW', 1, 'Shared course room for MSW · Year 1 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msw:term_year_2', 'MSW · Year 2', 'MSW', 2, 'Shared course room for MSW · Year 2 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msw:term_year_3', 'MSW · Year 3', 'MSW', 3, 'Shared course room for MSW · Year 3 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('college:pg_msw:term_year_4', 'MSW · Year 4', 'MSW', 4, 'Shared course room for MSW · Year 4 learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('club:club_genre_mystery', 'Mystery Book Club', 'Mystery', null, 'Shared book club for mystery readers. Mark spoilers clearly.'),
  ('club:club_genre_nonfiction', 'Non-fiction Book Club', 'Non-fiction', null, 'Shared book club for non-fiction readers. Mark spoilers clearly.'),
  ('work:work_operations', 'Operations Professionals', 'Operations', null, 'Shared room for operations professionals learning and sharing resources.'),
  ('reader:topic_personal_finance', 'Personal finance Readers', 'Personal finance', null, 'Shared reading room for personal finance books, passages, and notes.'),
  ('diploma:diploma_pg', 'PG diploma', 'PG diploma', null, 'Shared room for PG diploma learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_pg:term_semester_1', 'PG diploma · Semester 1', 'PG diploma', 1, 'Shared room for PG diploma · Semester 1 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_pg:term_semester_2', 'PG diploma · Semester 2', 'PG diploma', 2, 'Shared room for PG diploma · Semester 2 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_pg:term_year_1', 'PG diploma · Year 1', 'PG diploma', 1, 'Shared room for PG diploma · Year 1 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_pg:term_year_2', 'PG diploma · Year 2', 'PG diploma', 2, 'Shared room for PG diploma · Year 2 learners. Discuss coursework and share notes or PDFs.'),
  ('reader:topic_philosophy', 'Philosophy Readers', 'Philosophy', null, 'Shared reading room for philosophy books, passages, and notes.'),
  ('diploma:diploma_polytechnic', 'Polytechnic diploma', 'Polytechnic diploma', null, 'Shared room for Polytechnic diploma learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_polytechnic:term_semester_1', 'Polytechnic diploma · Semester 1', 'Polytechnic diploma', 1, 'Shared room for Polytechnic diploma · Semester 1 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_polytechnic:term_semester_2', 'Polytechnic diploma · Semester 2', 'Polytechnic diploma', 2, 'Shared room for Polytechnic diploma · Semester 2 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_polytechnic:term_semester_3', 'Polytechnic diploma · Semester 3', 'Polytechnic diploma', 3, 'Shared room for Polytechnic diploma · Semester 3 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_polytechnic:term_semester_4', 'Polytechnic diploma · Semester 4', 'Polytechnic diploma', 4, 'Shared room for Polytechnic diploma · Semester 4 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_polytechnic:term_semester_5', 'Polytechnic diploma · Semester 5', 'Polytechnic diploma', 5, 'Shared room for Polytechnic diploma · Semester 5 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_polytechnic:term_semester_6', 'Polytechnic diploma · Semester 6', 'Polytechnic diploma', 6, 'Shared room for Polytechnic diploma · Semester 6 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_polytechnic:term_year_1', 'Polytechnic diploma · Year 1', 'Polytechnic diploma', 1, 'Shared room for Polytechnic diploma · Year 1 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_polytechnic:term_year_2', 'Polytechnic diploma · Year 2', 'Polytechnic diploma', 2, 'Shared room for Polytechnic diploma · Year 2 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_polytechnic:term_year_3', 'Polytechnic diploma · Year 3', 'Polytechnic diploma', 3, 'Shared room for Polytechnic diploma · Year 3 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_polytechnic:term_year_4', 'Polytechnic diploma · Year 4', 'Polytechnic diploma', 4, 'Shared room for Polytechnic diploma · Year 4 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_polytechnic:term_year_5', 'Polytechnic diploma · Year 5', 'Polytechnic diploma', 5, 'Shared room for Polytechnic diploma · Year 5 learners. Discuss coursework and share notes or PDFs.'),
  ('diploma:diploma_polytechnic:term_year_6', 'Polytechnic diploma · Year 6', 'Polytechnic diploma', 6, 'Shared room for Polytechnic diploma · Year 6 learners. Discuss coursework and share notes or PDFs.'),
  ('college:college_pg_general', 'Postgraduate General', 'General College', null, 'Shared course room for Postgraduate General learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('exam:exam_family_professional', 'Professional qualification Room', 'Professional qualification', null, 'Shared study room for Professional qualification aspirants. Share practice questions, strategies, and PDFs.'),
  ('reader:topic_psychology', 'Psychology Readers', 'Psychology', null, 'Shared reading room for psychology books, passages, and notes.'),
  ('work:work_public_service', 'Public service Professionals', 'Public service', null, 'Shared room for public service professionals learning and sharing resources.'),
  ('college:research', 'Research Scholars', 'Research', null, 'Shared room for PhD and research scholars discussing papers, methodology, and notes.'),
  ('work:work_sales', 'Sales Professionals', 'Sales', null, 'Shared room for sales professionals learning and sharing resources.'),
  ('educator:educator_school', 'School Educators', 'School', null, 'Shared room for school educators exchanging lesson plans and study guides.'),
  ('club:club_genre_scifi', 'Science fiction Book Club', 'Science fiction', null, 'Shared book club for science fiction readers. Mark spoilers clearly.'),
  ('reader:topic_science', 'Science Readers', 'Science', null, 'Shared reading room for science books, passages, and notes.'),
  ('club:club_genre_self_improvement', 'Self-improvement Book Club', 'Self-improvement', null, 'Shared book club for self-improvement readers. Mark spoilers clearly.'),
  ('reader:topic_self_improvement', 'Self-improvement Readers', 'Self-improvement', null, 'Shared reading room for self-improvement books, passages, and notes.'),
  ('exam:exam_family_state', 'State exams Room', 'State exams', null, 'Shared study room for State exams aspirants. Share practice questions, strategies, and PDFs.'),
  ('exam:exam_family_teaching', 'Teaching Room', 'Teaching', null, 'Shared study room for Teaching aspirants. Share practice questions, strategies, and PDFs.'),
  ('work:work_technology', 'Technology Professionals', 'Technology', null, 'Shared room for technology professionals learning and sharing resources.'),
  ('reader:topic_technology', 'Technology Readers', 'Technology', null, 'Shared reading room for technology books, passages, and notes.'),
  ('college:college_ug_general', 'Undergraduate General', 'General College', null, 'Shared course room for Undergraduate General learners. Discuss syllabus topics, share diagrams, and upload study PDFs.'),
  ('exam:exam_family_university', 'University admission Room', 'University admission', null, 'Shared study room for University admission aspirants. Share practice questions, strategies, and PDFs.'),
  ('educator:educator_vocational', 'Vocational Educators', 'Vocational', null, 'Shared room for vocational educators exchanging lesson plans and study guides.'),
  ('work:work_other', 'Working Professionals', 'General', null, 'Shared room for general professionals learning and sharing resources.')
on conflict (track_key) where track_key is not null do update set
  title = excluded.title,
  subject = excluded.subject,
  semester = excluded.semester,
  topic_summary = excluded.topic_summary,
  audience = 'adult_room',
  auto_join_eligible = true,
  archived = false;

-- Atomic RPC: places the verified adult user into their single assigned track room,
-- leaving any previously active adult room automatically. Never bypasses bans or school isolation.
create or replace function public.sync_my_assigned_room(p_track_key text, p_alias text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room record;
  v_existing record;
  v_clean_alias text;
  v_suffix text;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthenticated');
  end if;

  if not pf_private.is_verified_adult(v_uid) then
    return jsonb_build_object('status', 'ineligible');
  end if;

  select id, title, subject, semester, topic_summary, track_key, slow_mode_seconds
    into v_room
  from public.rooms
  where track_key = p_track_key
    and audience = 'adult_room'
    and archived = false
    and auto_join_eligible = true
  limit 1;

  if not found then
    return jsonb_build_object('status', 'room_not_found');
  end if;

  -- Move user out of any other active adult room (never modify banned rows).
  update public.room_memberships m
  set status = 'left'
  from public.rooms r
  where m.room_id = r.id
    and m.user_id = v_uid
    and m.status = 'active'
    and r.audience = 'adult_room'
    and m.room_id <> v_room.id;

  select room_id, alias, role, status, muted_until
    into v_existing
  from public.room_memberships
  where room_id = v_room.id
    and user_id = v_uid
  limit 1;

  if found and v_existing.status = 'banned' then
    return jsonb_build_object('status', 'banned', 'roomId', v_room.id);
  end if;

  v_clean_alias := left(regexp_replace(btrim(coalesce(p_alias, '')), '[^A-Za-z0-9 _-]', '', 'g'), 32);
  if char_length(v_clean_alias) < 2 then
    v_clean_alias := 'Reader-' || upper(left(replace(v_uid::text, '-', ''), 5));
  end if;

  if found then
    if v_existing.status = 'left' then
      update public.room_memberships
      set status = 'active'
      where room_id = v_room.id
        and user_id = v_uid;
    end if;
    return jsonb_build_object(
      'status', 'assigned',
      'roomId', v_room.id,
      'alias', v_existing.alias,
      'role', v_existing.role
    );
  end if;

  if exists (
    select 1 from public.room_memberships
    where room_id = v_room.id and lower(alias) = lower(v_clean_alias)
  ) then
    v_suffix := upper(left(replace(v_uid::text, '-', ''), 4));
    v_clean_alias := left(v_clean_alias, 27) || '-' || v_suffix;
  end if;

  insert into public.room_memberships (room_id, user_id, alias, role, status)
  values (v_room.id, v_uid, v_clean_alias, 'member', 'active');

  return jsonb_build_object(
    'status', 'assigned',
    'roomId', v_room.id,
    'alias', v_clean_alias,
    'role', 'member'
  );
end;
$$;

revoke all on function public.sync_my_assigned_room(text, text) from public, anon;
grant execute on function public.sync_my_assigned_room(text, text) to authenticated;
