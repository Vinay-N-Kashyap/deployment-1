# 🚀 Resume & Job Portal

A full-stack React + Supabase application for resume building, job posting, and applicant tracking.

---

## ✨ Features

### 👤 Candidate
- Build and manage professional resumes with rich sections
- Upload a profile photo
- Live resume preview while editing
- ATS compatibility score (real-time local scoring)
- AI-powered ATS resume enhancement via Groq (free)
- Download resume as PDF (requires Python API)
- Browse and search job listings with **full company info**
- View company logo, industry, culture, benefits, and contact details per job
- Apply to jobs with resume + cover letter
- Track application status
- **Rejected applications are automatically removed** from your list

### 🏢 Recruiter
- **Company Profile Setup** on first login — logo, industry, size, about, culture, benefits, contact, location, social links
- Post, edit and manage job listings (with job type & experience level)
- Company details auto-populate when posting jobs
- Review all applications for your jobs
- **View candidate's full resume** inline + full screen modal
- Update applicant status: Pending → Shortlisted → Hired
- **Reject** removes the application from the candidate's side entirely
- Manage company profile from the Company tab

### 👨‍💼 Admin
- System overview with live stats
- Manage all users (activate / deactivate)
- View and remove any job posting
- Monitor all applications across the platform

---

## 🗂️ Project Structure

```
resume-job-portal/
├── src/
│   ├── pages/
│   │   ├── Login.jsx
│   │   ├── CandidateDashboard.jsx
│   │   ├── RecruiterDashboard.jsx
│   │   ├── AdminDashboard.jsx
│   │   ├── CompanyProfileSetup.jsx   ← NEW
│   │   └── ResumeBuilder.jsx
│   ├── components/
│   │   ├── ProtectedRoute.jsx
│   │   ├── FreeATSScorer.jsx
│   │   └── PremiumModal.jsx
│   ├── context/
│   │   └── AuthContext.jsx
│   ├── lib/
│   │   └── supabase.js
│   ├── styles/
│   │   └── global.css
│   ├── App.jsx
│   └── main.jsx
├── resume_pdf_api.py
├── requirements.txt
├── supabase_migration.sql            ← NEW — run this in Supabase SQL editor
├── .env.example
├── package.json
└── vite.config.js
```

---

## 🛠️ Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Set up environment variables
```bash
cp .env.example .env
# Fill in your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
```

### 3. Run Supabase SQL
Run your existing schema first, then run `supabase_migration.sql` to add:
- `company_profiles` table
- `job_type` and `experience_level` columns to `jobs`

### 4. Start the app
```bash
npm run dev
```

### 5. (Optional) PDF + AI API
```bash
pip install -r requirements.txt
python resume_pdf_api.py
```

---

## 🔑 Key Changes vs Previous Version

| Feature | Before | After |
|---------|--------|-------|
| Recruiter first login | Goes straight to dashboard | **Company profile setup page** |
| Job card for candidates | Shows basic info only | **Shows company logo, industry, culture, benefits** |
| Candidate applies | Selects resume | Same + company detail modal with full info |
| Recruiter views applicant | Sees name, email only | **Full resume inline + modal view** |
| Rejection | Updates status to 'rejected' | **Deletes application** — candidate sees it gone |
| Job form | 4 fields | **6 fields** + job type + experience level |
| Company tab | N/A | **Edit/view full company profile** |

---

## 🔐 User Roles

| Role | Access |
|------|--------|
| `candidate` | Resume builder, job search, apply |
| `recruiter` | Company profile, post jobs, manage applications |
| `admin` | Full system access |

> Admin accounts should only be created directly in the Supabase database.
