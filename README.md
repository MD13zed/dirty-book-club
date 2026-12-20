# 🔥 The Spicy Shelf

A private book club library for tracking, reviewing, and discussing reads together — with full Discord integration.

**Live at [thespicyshelf.vercel.app](https://thespicyshelf.vercel.app)**

---

## Features

### Library
- Add books with title, author, series, cover image, date read, total pages
- **Search to pre-fill** — type a title or author to look up book details from Open Library automatically. Fills in title, author, cover, and page count in one click.
- **Import from Goodreads** — upload your Goodreads library export CSV to bulk-import your read books. Covers fetched automatically via ISBN. Available to all members.
- Up to **8 genres** per book from a list of 350+
- **Trigger warnings** — optional tags shown as a collapsed toggle on book cards. Once you expand and dismiss them, the toggle stays hidden for that book — per member, persists across sessions
- All book cards are uniform size — books without covers show a styled placeholder
- Sort by recently added, recently read, highest rated, title, author, series
- Filter by genre using the colour strip at the top — on mobile, tapping shows a label with the active genre and a clear button
- Filter by reading status — All / Reading / Finished / Want to Read / DNF
- Search by title, author, or series

### Reading Progress
- Per-member status: Want to Read, Currently Reading, Finished, Did Not Finish
- Page tracking with automatic percentage bar when total pages are set
- DNF reason — leave a note when you stop, shown on your profile
- Status filter on the library to see only books you're reading, finished, etc.

### Reviews
- Star ratings (1–5) and written notes per member per book
- Club average rating shown on each book card
- Member avatars shown on cards indicating who has reviewed
- Click a reviewer's name in the book modal to go to their profile
- Filter your reviews by star rating on your profile page
- **Spoilers** — wrap text in `||double bars||` (or press the **Spoiler** button) and it stays hidden until tapped, here and in Discord
- **Spice rating** — alongside the stars you can give a book 1–5 peppers for heat (also `/review spice:`). The shelf shows the club average, sorting has a **Spiciest** option, and the peppers stay red-orange in every theme. It's the club's own rating — there's no outside source for spice to look up
- New reviews are announced in Discord once; editing a review never re-posts it, and a **Post to Discord** checkbox lets you keep a new one quiet

### Reading Now
- Dedicated tab showing every club member who is currently reading, with book cover, progress bar and percentage
- Updates in real time — tap any entry to open the book modal
- Tab label shows the active reader count at a glance

### Book Nominations & TBR Poll
- Nominate any library book for the next Book of the Month — button inside each card
- Previous BOTMs cannot be nominated again
- Upvote your favourite nominations (one vote per member) — nominations are always sorted by vote count so the most popular float to the top
- Nominations tab in the library shows the full shortlist with vote counts
- Admin posts a native Discord poll from the nominations shortlist
- Members vote directly in Discord on what to read next

### Book of the Month
- Admin picks a book and month, fires a Discord embed announcement
- Thread automatically created in the book discussions channel
- Gold BOTM banner on the book card with the month name
- **BOTM History tab** — all members can browse every past BOTM sorted newest first, with club average rating, review count, and page count per book
- **Countdown banner** — the current BOTM sits at the top of the library with days left to finish, your own progress, and the **discussion questions**. The admin sets an optional finish-by date and questions (one per line); the Discord announcement shows the date and the thread opens with the questions

### Series, Wrapped and sharing
- **Series tab** — every series with 2+ books in order, with what to read next and which books aren't in the library yet
- **Wrapped** — a member's year in books (finished, pages, busiest month, top rated, spiciest, genres, longest/quickest read)
- **Every book has a link** (`/book/<id>`); Discord posts link to it, and a shared link logs you in first, then opens the book

### Safety and privacy
- **Personal avoid list** — pick content warnings you'd rather avoid; matching books get a warning on the shelf, and you can hide them. Private to you
- **Download my data / Delete my account** on your profile
- **Server membership is re-checked** against Discord (once an hour per member); leave the server and access ends

### Club Stats
- A **Stats** page for every member: books and pages finished this year, books finished per month, top readers, rating breakdown, highest rated / most reviewed / spiciest books and the most common genres

### Member Profiles
- Discord avatar and username synced automatically on login
- Custom display name and bio
- Reading stats: books finished, currently reading, review count, average rating
- Reviews filterable by star rating
- Reading progress list with DNF reasons shown
- Theme picker — saves per member
- **Yearly reading goal** — set a "books this year" goal and watch the progress bar fill as you finish books

### Admin Dashboard
- Stats: total books, reviews, members, average rating, top rated books, genre breakdown
- Member management: grant/revoke admin, remove members
- Recent activity feed
- Book of the Month picker with Discord announcement and thread creation
- Nominations management and TBR poll posting to Discord

### Themes
6 dark themes per member: Dark Purple, Midnight, Rose Gold, Dark Forest, Deep Ocean, Blood Moon

### Discord Bot — 19 Slash Commands (+ Krillion)

| Command | What it does |
|---|---|
| `/shelf` | Shows the 5 most recently added books |
| `/botm` | Shows the current Book of the Month, with its finish-by date, days left and discussion |
| `/stats` | Club stats — books, reviews, members, avg rating, total pages read, top rated, most reviewed, spiciest, most active reader this month |
| `/search title:` | Search the library (title box autocompletes); results link to the book on the site |
| `/review title: rating: notes: spice:` | Submit or update a review |
| `/reading title: status: page:` | Update reading progress |
| `/myshelf` | See your full reading list, filterable by status |
| `/nominations` | See the current nomination shortlist with vote counts |
| `/nominate title:` | Nominate a book for Book of the Month (same rules as the website) |
| `/vote title:` | Add or remove your vote on a nominated book |
| `/spicy` | The club's spiciest books by average pepper rating |
| `/goal [books:]` | Your books-this-year progress; give `books:` to set the goal |
| `/pick [genre:]` | A random book you haven't started — skips anything on your private avoid list |
| `/leaderboard` | Who has read the most books and left the most reviews |
| `/members` | Everyone in the club with their reading stats. Add `user:@someone` to look up a specific member — shows their currently reading list with progress bars, recent reviews, and favourite genre |
| `/getting-started` | Full guide to everything you can do — only visible to you |
| `/dialed score:` | Submit your daily [Dialed.gg](https://dialed.gg) score (0–50) |
| `/dialed leaderboard` | Pull today's Dialed.gg standings on demand |

### Mobile
Installable as a PWA on iOS (Safari → Add to Home Screen) and Android (Chrome → Add to Home Screen)

### Weekly Digest
- Posted automatically to `library-updates` every Sunday at 12pm UTC via [cron-job.org](https://cron-job.org)
- Includes: current Book of the Month, manually added books this week, who's currently reading with progress bars, reviews left this week, and current nominations
- **🎉 Club Applause** — top 3 readers (most books finished this calendar month) and top 3 reviewers (most reviews left this calendar month), with medal rankings
- Falls back to a "Quiet week 🌙" message if nothing happened

### Cron jobs run once per period
`/api/digest` (once a day), `/api/yearend` (once a year) and the two Dialed endpoints (once per Dialed day) remember that they ran (`cron_runs` table, `backend/db/v6_migration.sql`), so a retry or a repeated call posts nothing the second time. Add `?force=1` to run one again on purpose.

### Where the API's packages live
The API deploys from the `backend/` folder (Vercel → Settings → Build and Deployment → Root Directory = `backend`), so its dependencies are listed only in `backend/package.json`. The root `package.json` has no dependencies; the frontend has its own in `frontend/package.json`.

### Daily Dialed.gg posts
- **Morning** (`/api/dialed-morning`, cron-job.org): pings `@here` and posts the day's game links (Dialed.gg, Krillion, Wordle, Daily Word Wheel). No leaderboard.
- **Evening** (`/api/dialed-evening`, schedule it before midnight Eastern): posts everyone's final Dialed.gg scores and the winner, with the Krillion standings in the same post (split into extra messages if the list is too long for one). Only players who logged a score are listed. No pings.
- `/dialed score:` only records the score and replies privately to the submitter; it doesn't post or edit anything public.
- `/krillion score:` takes the pasted Krillion share (or just the number). Any member can log a score for another with `user:`; only a higher score replaces the day's stored one. `/krillion leaderboard` shows today's standings. Needs `backend/db/v7_migration.sql` and a re-run of `register-commands.js`.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router, TanStack Query (cached data), lucide-react (icons) |
| Backend | Node.js, Express (Vercel serverless) |
| Database | PostgreSQL via Neon |
| Auth | Discord OAuth2 + JWT |
| Images | Cloudinary |
| Discord | Webhooks + Bot (slash commands via Interactions API) |
| Hosting | Vercel (frontend + backend, free) |

---

## Database Schema

```
members           — Discord ID, username, avatar, bio, theme, admin flag, yearly reading goal
books             — title, author, series, cover, date read, total pages, BOTM month + finish-by date + discussion questions
book_genres       — up to 8 genres per book
book_tw           — trigger warning tags per book
reviews           — rating + spice + notes per member per book
reading_progress  — status, current page, DNF reason per member per book
nominations       — book nominations for BOTM voting
nomination_votes  — one vote per member per nomination
```

---

## Environment Variables

### Backend (Vercel)

| Variable | Description |
|---|---|
| `DATABASE_URL` | Neon PostgreSQL connection string |
| `JWT_SECRET` | Long random string for signing tokens |
| `DISCORD_CLIENT_ID` | Discord application client ID |
| `DISCORD_CLIENT_SECRET` | Discord application client secret |
| `DISCORD_REDIRECT_URI` | OAuth callback URL |
| `DISCORD_BOT_TOKEN` | Bot token for announcements and slash commands |
| `DISCORD_APP_PUBLIC_KEY` | For verifying slash command signatures |
| `DISCORD_GUILD_ID` | The club's server ID. Only members of this server can log in; also used for instant command registration |
| `DISCORD_WEBHOOK_ANNOUNCEMENTS` | Webhook for new books/reviews channel |
| `DISCORD_WEBHOOK_BOTM` | Webhook for book discussions channel |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `CRON_SECRET` | Bearer token required to call `/api/digest`, `/api/yearend`, `/api/dialed-morning` and `/api/dialed-evening`. If it isn't set those endpoints refuse every request |
| `FRONTEND_URL` | Frontend deployment URL |
| `API_URL` | Backend deployment URL |
| `DIALED_CHANNEL_ID` | Channel where the daily Dialed.gg morning reminder and final leaderboard are posted |
| `DISCORD_ROLE_BOOK_CLUB` | Optional. Role pinged for Book of the Month, TBR polls, the digest and year-end post. Defaults to the club's current role |
| `DISCORD_BOTM_CHANNEL_ID` | Optional. Channel for Book of the Month announcements and TBR polls. Defaults to the club's current channel |
| `DISCORD_ROLE_PINGS` | Optional. Set to `off` to silence all role pings. Pings are also skipped automatically on Vercel Preview deployments |
| `SLASH_DEFER_MS` | Optional. A slash command still running after this many ms (default 1800) is answered with "thinking…" and finished in the background. `0` turns it off |
| `VITE_API_URL` | (Frontend project) address of the backend, e.g. `https://your-api.vercel.app`. The login button and every API call use it |
| `CLUB_TIMEZONE` | Optional. Timezone for finish dates, "this month" and the year-end post. Defaults to `America/Aruba` |

### Frontend (Vercel)

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend deployment URL |

---

## Making Someone Admin

After they log in with Discord for the first time, run in Neon SQL Editor:

```sql
UPDATE members SET is_admin = TRUE WHERE discord_id = 'THEIR_DISCORD_USER_ID';
```

---

## Registering Bot Commands

Run once from the backend/ directory with .env filled in:

```bash
node register-commands.js
```

Re-run whenever new commands are added.

---

## Importing from Goodreads

Any member can import their read books from a Goodreads library export:

1. In Goodreads go to **My Books → Import/Export → Export Library** and download the CSV
2. In the app click **📥 Import from Goodreads** in the library header
3. Upload the CSV — only books from your "Read" shelf are shown
4. Deselect any books you don't want to import
5. Click Import — covers are fetched automatically using the ISBN

Genres and trigger warnings can be added to imported books by clicking into them afterwards.

---

## Scheduled Jobs (cron-job.org)

The weekly digest, year-end digest and Book of the Month reminder are triggered by [cron-job.org](https://cron-job.org) (free) — not Vercel cron, and no server/SSH involved.

| Job | Endpoint | Schedule |
|---|---|---|
| Weekly Digest | `GET /api/digest` | Sundays, 12:00 UTC |
| Year-End Digest | `GET /api/yearend` | End of year |
| Book of the Month reminder | `GET /api/botm-reminder` | **Daily** (e.g. 13:00 UTC) — it only posts 3 days before, 1 day before and on the finish-by date; the other days it does nothing |

Each job sends `Authorization: Bearer <CRON_SECRET>` as a custom header. To change the schedule, edit the job directly in the cron-job.org dashboard — no code changes needed, the routes compute "this week" / "this month" / "this year" relative to whenever they're called.

---

## Deploying Updates

```bash
git add .
git commit -m "your update message"
git push origin master
```

Vercel auto-deploys both frontend and backend on every push.

---

## Development

`backend/db/schema.sql` is the complete, current schema (safe to re-run). The numbered `v*_migration.sql` files are the upgrade steps for an existing database — run any you haven't yet in the Neon SQL Editor **before** deploying the release that needs them (the CHANGELOG says which).

```bash
cd backend  && npm install && npm run lint    # ESLint (errors fail CI, warnings don't)
cd frontend && npm install && npm run lint && npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs the same checks on every push and pull request. `.prettierrc.json` holds the formatting rules if you want to use Prettier (`npx prettier --write <file>`); it isn't enforced.

Security notes: logins carry a signed 30-day token, but the server re-checks on every request that the member still exists, and admin rights are always read from the database — never from the token. Discord login uses an OAuth `state` check, slash-command requests are signature-verified, and cron endpoints require `CRON_SECRET`.

---

## Free Services Used

| Service | What for | Free limit |
|---|---|---|
| Vercel | Frontend + backend hosting | Unlimited hobby projects |
| Neon | PostgreSQL database | 0.5GB, never pauses |
| Cloudinary | Book cover image storage | 25GB storage, 25GB bandwidth/month |
| Discord | OAuth login + bot + webhooks | Free |
| cron-job.org | Weekly/year-end digest scheduling | Free |
| Open Library | Book metadata + cover lookup | Free, no API key needed |
