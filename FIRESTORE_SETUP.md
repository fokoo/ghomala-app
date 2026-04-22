# Firestore + Firebase Hosting Setup

## 1. Firebase project

1. Go to [console.firebase.google.com](https://console.firebase.google.com)
2. Create or reuse the project from `ghomala-hybrid`
3. Enable **Firestore Database** (production mode)
4. Enable **Hosting**

## 2. Fill in `src/environments/environment.ts`

Project Settings → Your apps → Web app → SDK snippet:

```typescript
firebase: {
  apiKey:            'AIzaSy...',
  authDomain:        'your-project.firebaseapp.com',
  projectId:         'your-project-id',
  storageBucket:     'your-project.firebasestorage.app',
  messagingSenderId: '1234567890',
  appId:             '1:1234...',
},
```

Also update `.firebaserc`:
```json
{ "projects": { "default": "your-project-id" } }
```

## 3. Firestore security rules

**Firebase Console → Firestore → Rules** — paste this:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /chapters/{chapterId} {
      // Anyone can read (ghomala-hybrid needs public read)
      allow read: if true;
      // Only authenticated users can write
      allow write: if request.auth != null;
    }
  }
}
```

Click **Publish**.

## 4. Deploy to Firebase Hosting

```powershell
npm install -g firebase-tools
firebase login
npm run deploy
# = ng build --configuration production && firebase deploy --only hosting
```

## 5. Import the sample chapters

Option A — **In the app**: Lessons → **⬆ Import All** → select the `.js` file from `ghomala-hybrid`.
The parser handles both valid JSON and JS object literal syntax (unquoted keys, single quotes).

Option B — **New chapter form**: click **⬆ Import JSON** to load one chapter at a time.

## 6. Supabase `chapters` table

Run this in **Supabase SQL Editor** (already in `supabase-schema.sql`):

```sql
create table if not exists public.chapters (
  id text primary key,
  label_gh text, label_fr text, label_en text,
  lessons jsonb default '[]',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
```

Every save writes to **both** Firestore and Supabase.
If Firestore is not yet configured, saves fall back to Supabase only.

## 7. Local draft auto-save

The chapter form auto-saves to `localStorage` every 60 seconds.
A **💾 Save draft locally** button saves manually.
On re-opening an edit page, a banner appears if a newer draft exists.
Drafts are cleared automatically after a successful save to Firestore.
