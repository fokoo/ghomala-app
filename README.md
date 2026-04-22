# Ghomala' Dictionary — Admin Platform

Angular 19 + Supabase + Vercel. Manage the Ghomala' language dictionary and lessons.

---

## Quick Start (local)

### 1. Install
```powershell
cd ghomala-app
npm install
```

### 2. Create Supabase project
1. Go to [supabase.com](https://supabase.com) → New Project
2. **SQL Editor** → run `supabase-schema.sql` (entire file)
3. **SQL Editor** → run `supabase-search-function.sql`
4. **Settings → API** → copy **Project URL** and **anon public** key

### 3. Add credentials
Edit `src/environments/environment.ts`:
```typescript
export const environment = {
  production: false,
  supabaseUrl: 'https://xxxx.supabase.co',   // ← your URL
  supabaseKey: 'eyJhbGci...',                 // ← your anon key
};
```

### 4. Run
```powershell
npm start
# → http://localhost:4200
```

### 5. Create your admin account
1. Go to `http://localhost:4200/auth/register` and register
2. Supabase dashboard → **Table Editor** → `profiles`
3. Find your row → set `role` to `admin`
4. Refresh the app

---

## Deploy to Vercel

```powershell
npm i -g vercel
vercel

# Add environment variables in Vercel dashboard (or CLI):
vercel env add SUPABASE_URL
vercel env add SUPABASE_ANON_KEY

vercel --prod
```

The `vercel.json` configures the build command (`npm run vercel-build`) which:
1. Runs `node scripts/set-env.js` to inject env vars into `environment.prod.ts`
2. Runs `ng build --configuration production`

---

## Project Structure

```
src/app/
├── app.routes.ts                    15 routes
├── app.config.ts                    Angular 19 bootstrap
├── admin/                           Stats, user roles, word filters
├── auth/
│   ├── login/                       Sign in (Enter key + returnUrl)
│   └── register/                    Sign up
├── dashboard/                       Stats cards, audio progress, recent words
├── dictionary/
│   ├── word-list/                   Search, filter, paginate (25/page)
│   ├── word-form/                   Full word editor + audio upload workflow
│   ├── word-detail/                 Read-only word view
│   └── import-export/               Drag-drop JSON import, filtered export
├── lessons/
│   ├── lesson-list/                 Grouped by level
│   └── lesson-form/                 Bilingual content + exercises editor
├── layout/                          Sidebar + mobile hamburger
├── profile/                         Name + password change
└── shared/
    ├── components/
    │   ├── confirm-modal            Reusable confirmation dialog
    │   ├── tag-input                Array field (Enter/comma to add)
    │   └── toast-container          Fixed bottom-right notifications
    ├── guards/
    │   └── auth.guard               authGuard / editorGuard / adminGuard
    ├── models/index.ts              Word, Lesson, Exercise, Profile types
    └── services/
        ├── auth.service             getSession() → ready signal → guards
        ├── word.service             CRUD + search + import/export
        ├── lesson.service           CRUD + hydration
        ├── supabase.service         Single Supabase client (no-op lock)
        └── toast.service            Signal-based toast queue
```

---

## Roles

| Role   | View | Add/Edit words & lessons | Delete | Admin panel |
|--------|------|--------------------------|--------|-------------|
| viewer | ✓    | ✗                        | ✗      | ✗           |
| editor | ✓    | ✓                        | ✗      | ✗           |
| admin  | ✓    | ✓                        | ✓      | ✓           |

Admins can change any user's role from **Admin Panel → Users**.

---

## JSON Import Format

```json
[
  {
    "id_ghom": "GHM-001",
    "word_ghomala": "mà",
    "tone_pattern_ghomala": "L",
    "words_french": ["moi", "je"],
    "words_english": ["I", "me"],
    "class_gram": ["pronoun"],
    "examples_ghomala": ["mà ŋkɛ̀"],
    "examples_french": ["je vais"],
    "validated_bool": false,
    "author": "Your Name"
  }
]
```

Drag the file onto the Import page. Records with a matching `id_ghom` are updated (upsert); others are inserted.

---

## Tech

| Layer    | Technology                                  |
|----------|---------------------------------------------|
| Frontend | Angular 19, standalone components, signals  |
| Backend  | Supabase (Postgres + Auth + Storage)        |
| Hosting  | Vercel                                      |
| Fonts    | Playfair Display + DM Sans                  |
