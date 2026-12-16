# GuideMent

GuideMent is a full-stack online learning marketplace and academy operations console. Learners can discover, purchase, and complete courses; instructors can apply to teach and build courses; and administrators can manage the catalog, learners, payments, marketing, affiliate activity, and platform operations from one web application.

The frontend is a React single-page application backed by Supabase for authentication, database access, storage, and server-side payment functions.

## What the app includes

### Learning marketplace

- Public landing page with configurable hero content, categories, and featured courses.
- Course catalog with search, category filtering, course detail pages, wishlists, and learner profiles.
- Email/password authentication, password reset, and role-based access.
- Course player with lessons, video uploads, chapter quizzes, progress tracking, and certificate generation.
- Learner dashboard for enrolled courses and progress.

### Instructor tools

- Instructor application flow.
- Instructor dashboard for creating, editing, and publishing courses.
- Curriculum authoring for course modules, lessons, and supporting course content.

### Administration

- A dedicated `/admin` console for authorized administrators, with the public navigation hidden.
- Dashboard metrics, course approval, instructor-application review, learner management, course management, content editing, coupons, payment-attempt and retry views, student-progress reports, and revenue analytics.
- Curriculum hub, affiliate management, referral logs, payout queue, fraud center, and campaign-management panels.
- Admin, instructor, and support roles. The `support` role is included in the database migration and Supabase-generated type definitions.

### Payments and affiliates

- Razorpay order creation and payment verification through Supabase Edge Functions.
- Affiliate landing page, links, analytics, commissions, and payouts.
- Admin-side views for payment retries, purchase attempts, affiliates, referrals, payouts, and fraud review.

## Technology

- **Frontend:** React 18, TypeScript, Vite, React Router
- **UI:** Tailwind CSS, shadcn/ui, Radix UI, Lucide icons
- **Server state:** TanStack Query
- **Backend:** Supabase (Auth, Postgres, Storage, Edge Functions)
- **Payments:** Razorpay Edge Functions
- **Testing:** Vitest and Testing Library

## Getting started

### Prerequisites

- Node.js 20 or later
- npm 10 or later
- A Supabase project, or the Supabase CLI for local development

### Install and run

```bash
git clone <your-repository-url>
cd guidement
npm install
npm run dev
```

Vite prints the local development URL (normally `http://localhost:5173`) after the server starts.

### Configure Supabase

Create a `.env.local` file in the repository root:

```dotenv
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-supabase-anon-or-publishable-key>
```

Do not commit this file or any service-role key. The browser client only uses the public/publishable key.

Apply the SQL files in `supabase/migrations/` to the associated Supabase database. With the Supabase CLI connected to the project, this is typically:

```bash
supabase db push
```

The repository also contains these Edge Functions, which must be deployed and configured in Supabase for the relevant features:

```bash
supabase functions deploy razorpay-create-order
supabase functions deploy razorpay-verify-payment
supabase functions deploy course-ai-chat
```

Configure any required function secrets—such as Razorpay credentials—in the Supabase project, never in `VITE_` environment variables.

## Available scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm run build` | Produce a production build in `dist/`. |
| `npm run preview` | Serve the production build locally. |
| `npm run lint` | Run ESLint across the project. |
| `npm run test` | Run the Vitest test suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |

## Main routes

| Route | Description |
| --- | --- |
| `/` | Public landing page. |
| `/courses` | Course catalog. |
| `/course/:slug` | Course details and purchase entry point. |
| `/learn/:slug` | Course player for enrolled learners. |
| `/dashboard` | Learner dashboard. |
| `/instructor/dashboard` | Instructor workspace. |
| `/admin` | Role-protected academy administration console. |
| `/affiliate` | Affiliate program entry point and workspace. |

## Roles and access

The app uses `user_roles` to determine access. The currently supported application roles are:

- `admin` — platform administration and the `/admin` console.
- `instructor` — course creation and instructor tools.
- `support` — support-team role available for administrative team assignment.
- `student` — learner-facing features.

Assign privileged roles deliberately in the database or through approved admin tooling. Row-level security policies should always be validated before production deployment.

## Project structure

```text
src/
  components/            Shared UI plus admin, instructor, and player features
  contexts/              Authentication and role context
  integrations/supabase/ Supabase client and generated database types
  pages/                 Public, learner, instructor, admin, and affiliate routes
  lib/                   Upload, certificate, and tracking helpers
supabase/
  functions/             Edge Functions for payments and AI chat
  migrations/            Database schema and role migrations
```

## Production notes

- Set the Supabase Auth site URL and redirect URLs for your production domain.
- Deploy the Edge Functions and provide their server-side secrets before enabling payments or AI features.
- Review every Supabase row-level security policy, storage bucket policy, and role assignment flow.
- The admin console is intended for authenticated `admin` users; do not rely on frontend route checks as the only authorization control.

## Contributing

1. Create a branch for your change.
2. Run `npm run lint`, `npm run test`, and `npm run build` before opening a pull request.
3. Include any required Supabase migration alongside schema changes.
4. Keep generated database types synchronized with database changes.