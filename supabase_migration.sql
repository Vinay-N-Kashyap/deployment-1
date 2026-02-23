-- =====================================================
-- ADD THIS TO YOUR SUPABASE SQL EDITOR
-- Run AFTER your existing schema is set up
-- =====================================================

-- Company Profiles table (for recruiters)
CREATE TABLE IF NOT EXISTS company_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_id UUID REFERENCES users(id) ON DELETE CASCADE UNIQUE,

  -- Identity
  company_name TEXT NOT NULL,
  tagline TEXT DEFAULT '',
  logo_url TEXT DEFAULT '',

  -- Classification
  industry TEXT DEFAULT '',
  company_size TEXT DEFAULT '',
  founded_year TEXT DEFAULT '',

  -- Online presence
  website TEXT DEFAULT '',
  linkedin_url TEXT DEFAULT '',
  twitter_url TEXT DEFAULT '',

  -- Location
  headquarters TEXT DEFAULT '',
  city TEXT DEFAULT '',
  state TEXT DEFAULT '',
  country TEXT DEFAULT '',
  pincode TEXT DEFAULT '',

  -- About
  about TEXT DEFAULT '',
  mission TEXT DEFAULT '',
  culture TEXT DEFAULT '',
  benefits TEXT DEFAULT '',

  -- Contact
  contact_name TEXT DEFAULT '',
  contact_email TEXT DEFAULT '',
  contact_phone TEXT DEFAULT '',

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS policies for company_profiles
ALTER TABLE company_profiles ENABLE ROW LEVEL SECURITY;

-- Anyone authenticated can view company profiles (so candidates can see them on job cards)
CREATE POLICY "Anyone can view company profiles"
  ON company_profiles FOR SELECT
  USING (auth.role() = 'authenticated');

-- Recruiters can insert their own profile
CREATE POLICY "Recruiters can insert own company profile"
  ON company_profiles FOR INSERT
  WITH CHECK (auth.uid() = recruiter_id);

-- Recruiters can update their own profile
CREATE POLICY "Recruiters can update own company profile"
  ON company_profiles FOR UPDATE
  USING (auth.uid() = recruiter_id);


-- =====================================================
-- ALSO ADD job_type and experience_level to jobs table
-- (if not already present)
-- =====================================================
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS job_type TEXT DEFAULT '';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS experience_level TEXT DEFAULT '';


-- =====================================================
-- FOREIGN KEY hint for Supabase PostgREST join:
-- The query in CandidateDashboard uses:
--   company_profiles!jobs_recruiter_id_fkey(...)
-- This works automatically because jobs.recruiter_id references users.id
-- and company_profiles.recruiter_id also references users.id.
-- If the join doesn't resolve, use a view or RPC instead.
-- =====================================================
