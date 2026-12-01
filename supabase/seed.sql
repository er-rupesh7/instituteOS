-- CoachHub / InstituteOS Local Development Seed Data
-- Safe to run repeatedly (idempotent ON CONFLICT DO NOTHING).
-- Does NOT create real user credentials; link auth users via Supabase Studio.

INSERT INTO public.organizations (id, name, slug, primary_color, default_locale, status)
VALUES (
  '10000000-0000-4000-8000-000000000001',
  'Apex Science Academy',
  'demo-academy',
  '#1d4ed8',
  'en',
  'active'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.organization_branding (
  organization_id,
  institute_name,
  short_name,
  primary_color,
  secondary_color,
  login_title,
  login_subtitle,
  header_tagline,
  website_title,
  website_description,
  contact_email,
  contact_phone,
  address,
  footer_text,
  default_locale
)
VALUES (
  '10000000-0000-4000-8000-000000000001',
  'Apex Science Academy',
  'Apex',
  '#1d4ed8',
  '#0f172a',
  'Apex Science Academy Student & Parent Portal',
  'Sign in with your registered mobile number or institute account',
  'NEET • JEE • Foundation Excellence',
  'Apex Science Academy — NEET, JEE & Foundation Coaching',
  'Structured classroom and online coaching with scholarship tests, personalized mentoring, DPPs, and transparent parent progress reports.',
  'admissions@apexacademy.local',
  '+919800000001',
  'FC Road, Shivajinagar, Pune, Maharashtra 411004',
  '© Apex Science Academy. Dedicated to Academic Excellence.',
  'en'
)
ON CONFLICT (organization_id) DO NOTHING;

INSERT INTO public.institute_payment_settings (
  organization_id,
  upi_id,
  account_holder_name,
  bank_account_number,
  ifsc_code,
  bank_name,
  payment_instructions,
  accepted_methods,
  require_payment_proof
)
VALUES (
  '10000000-0000-4000-8000-000000000001',
  'apexacademy@upi',
  'Apex Science Academy Trust',
  '50200012345678',
  'HDFC0000123',
  'HDFC Bank',
  'Pay using UPI (apexacademy@upi) or NEFT/IMPS. Enter the 12-digit UTR number after payment for verification within 24 hours.',
  ARRAY['upi', 'bank_transfer', 'cash']::text[],
  false
)
ON CONFLICT (organization_id) DO NOTHING;

INSERT INTO public.branches (id, organization_id, name, code, city, is_default)
VALUES (
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'Pune Main Campus',
  'PUNE-MAIN',
  'Pune',
  true
)
ON CONFLICT (organization_id, code) DO NOTHING;

INSERT INTO public.subjects (id, organization_id, name, code)
VALUES
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Physics', 'PHY'),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Chemistry', 'CHEM'),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Mathematics', 'MATH')
ON CONFLICT (organization_id, code) DO NOTHING;

INSERT INTO public.fee_plans (id, organization_id, name, course_name, total_amount_inr, installments_json, is_active)
VALUES (
  '40000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'Arjuna JEE 1-Year Fee Plan',
  'Arjuna JEE Advanced',
  85000.00,
  '[{"installment":1,"amount":45000,"label":"Admission Installment"},{"installment":2,"amount":40000,"label":"Term 2 Installment"}]'::jsonb,
  true
)
ON CONFLICT DO NOTHING;

INSERT INTO public.public_courses (id, organization_id, title, target_exam, eligibility, batch_schedule, fee_summary, display_order, is_published)
VALUES
  ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Arjuna 2-Year Integrated JEE', 'JEE Main & Advanced', 'Class 10 Passed / Entering Class 11', 'Morning & Afternoon Batches', 'Up to 75% Merit Scholarship', 1, true),
  ('50000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Sankalp NEET Medical Target', 'NEET UG', 'Class 11, 12 & Repeaters', 'Daily NCERT + DPP Drilling', 'Installment Plan Available', 2, true),
  ('50000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Foundation Science & Olympiads', 'Boards + NTSE / Olympiads', 'Class 8, 9 & 10', 'Evening & Weekend Batches', 'Foundation Diagnostic Test', 3, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.faculty_members (id, organization_id, full_name, designation, subject_specialty, qualification, experience_years, bio, display_order, is_published)
VALUES
  ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Prof. Arvind Deshmukh', 'Head of Physics', 'Physics', 'M.Tech, IIT Bombay', 14, 'Specializes in Mechanics, Electrodynamics, and visual concept building for JEE & NEET.', 1, true),
  ('60000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Dr. Sneha Joshi', 'Senior Chemistry Mentor', 'Organic & Physical Chemistry', 'Ph.D. Chemistry', 11, 'Known for NCERT line-by-line mastery and reaction mechanism frameworks.', 2, true),
  ('60000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Prof. Vikram Kulkarni', 'Lead Mathematics Faculty', 'Mathematics', 'M.Sc. Mathematics', 12, 'Mentored 300+ students into IITs, NITs, and top state engineering colleges.', 3, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.topper_achievements (id, organization_id, student_name, exam_name, rank_or_score, achievement_year, quote, publication_consent_granted, display_order, is_published)
VALUES
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Ananya Patil', 'NEET UG', '695 / 720 (AIR 412)', 2026, 'Weekly topic diagnostics and remedial DPPs helped me eliminate negative marking in Physics.', true, 1, true),
  ('70000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Rohan Deshpande', 'JEE Main', '99.78 Percentile', 2026, 'Consistent mock tests and mentor doubt sessions kept my accuracy above 90%.', true, 2, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.testimonials (id, organization_id, author_name, author_role, cohort_label, quote, rating, publication_consent_granted, is_published)
VALUES
  ('80000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Mrs. Madhuri Kulkarni', 'parent', 'Parent of Class 12 JEE Student', 'Weekly attendance alerts and transparent test scorecards kept us completely informed throughout the year.', 5, true, true),
  ('80000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Siddharth Nair', 'student', 'Sankalp NEET Batch', 'Weak-topic remedial sheets helped turn Rotational Motion from my weakest chapter into a scoring area.', 5, true, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.announcements (id, organization_id, title, summary, category, cta_label, cta_href, is_published)
VALUES
  ('90000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Admissions & Merit Scholarship Test — Batch 2027', 'Register now for our upcoming Scholarship Cum Admission Test and unlock up to 75% tuition fee scholarship.', 'scholarship', 'Apply for Scholarship Test', '#enquiry', true),
  ('90000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Upcoming Sunday All-Institute Mock Test', 'Physics, Chemistry & Biology/Maths full-syllabus online + classroom diagnostic test at 10:00 AM.', 'upcoming_test', 'Student Login', '/login/otp', true)
ON CONFLICT (id) DO NOTHING;
