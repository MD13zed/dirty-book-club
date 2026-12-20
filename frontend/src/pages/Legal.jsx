import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useTheme } from "../App";

const UPDATED = "December 19, 2026";
const SITE = "The Spicy Shelf";

// Shared layout for the two legal pages. They are public (no login needed) so Discord and
// anyone considering joining can read them.
function LegalPage({ title, children }) {
  const { C } = useTheme();
  return (
    <main id="main" style={{ maxWidth: 760, margin: "0 auto", padding: "28px 20px 64px" }}>
      <Link to="/" className="btn btn-ghost" style={{ textDecoration: "none", marginBottom: 22 }}>
        <ArrowLeft size={14} aria-hidden="true" /> Back to {SITE}
      </Link>
      <h1 style={{ fontFamily: "var(--font-display)", fontSize: 34, fontWeight: 900, fontStyle: "italic", color: C.accent, lineHeight: 1.15 }}>{title}</h1>
      <p style={{ fontFamily: "var(--font-ui)", fontSize: 13, color: C.dim, margin: "6px 0 26px" }}>Last updated {UPDATED}</p>
      <div style={{ fontFamily: "var(--font-body)", fontSize: 18, lineHeight: 1.65, color: C.text, display: "flex", flexDirection: "column", gap: 14 }}>
        {children}
      </div>
    </main>
  );
}

const H = ({ children }) => {
  const { C } = useTheme();
  return <h2 style={{ fontFamily: "var(--font-display)", fontSize: 21, color: C.accent, marginTop: 14 }}>{children}</h2>;
};
const UL = ({ items }) => <ul style={{ paddingLeft: 22, display: "flex", flexDirection: "column", gap: 6 }}>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>;

export function Terms() {
  return (
    <LegalPage title="Terms of Service">
      <p>
        {SITE} is a free, private book-club website and Discord bot run by an individual hobbyist (“the Admin”) for the members of one
        book club’s Discord server. By logging in or using the Discord bot you agree to these terms. If you don’t agree, please don’t use it.
      </p>

      <H>1. Who can use it</H>
      <UL items={[
        "You must be 18 or older. The club discusses adult fiction, and the site contains adult themes and trigger-warning tags.",
        "You must be a member of the club’s Discord server and follow that server’s rules.",
        "You must follow Discord’s Terms of Service and Community Guidelines. Logging in uses your Discord account.",
      ]} />

      <H>2. Your account</H>
      <p>
        You log in with Discord; there is no separate password. You’re responsible for what happens under your account. The Admin can
        remove any member or content at any time, for example if the rules below are broken or if you leave the server.
      </p>

      <H>3. What you post</H>
      <p>
        You can add books, ratings, reviews, notes, a bio, reading progress, nominations, votes and cover images. You keep ownership of
        what you write. By posting it you allow {SITE} to store it and show it to other club members, and (for new reviews, new books and
        Book of the Month posts) to post it in the club’s Discord channels. Only post things you’re entitled to share. Book covers and details
        come from public book databases and are used only to identify books.
      </p>

      <H>4. Ground rules</H>
      <UL items={[
        "Be kind. No harassment, hate, threats, or targeting of other members.",
        "Nothing illegal. Absolutely no sexual content involving minors, and no sexual or private content about real people.",
        "Respect other readers: use the spoiler tool for plot details and honest trigger-warning tags for books you add.",
        "Don’t spam, scrape the site, probe it for weaknesses, or try to access other people’s data or the Admin’s accounts. If you find a security problem, please tell the Admin instead.",
        "Don’t share other members’ personal information.",
      ]} />

      <H>5. Discord bot and posts</H>
      <p>
        The bot answers slash commands (such as /review, /reading and /stats) and posts announcements, weekly and year-end summaries and
        daily game results in the club’s server. What it posts can be seen by everyone who can see that channel, and Discord’s own terms and
        retention apply to those messages.
      </p>

      <H>6. No guarantees</H>
      <p>
        {SITE} is a free hobby project provided “as is”. It may be slow, change, lose data, or shut down at any time, with or without notice.
        We try to keep things working and safe, but we can’t promise it. To the fullest extent the law allows, the Admin isn’t liable for
        any loss or damage that comes from using it. Nothing here limits rights you have under law that can’t be waived.
      </p>

      <H>7. Ending things</H>
      <p>
        You can stop using the site at any time and ask the Admin to delete your data (see the Privacy Policy). The Admin may suspend or remove
        accounts that break these terms.
      </p>

      <H>8. Changes</H>
      <p>
        These terms may be updated. The date at the top shows the latest version. Using the site after a change means you accept it.
      </p>

      <H>9. Contact</H>
      <p>Questions or requests: message the Admin (Zedd) on the club’s Discord server.</p>
      <p style={{ fontSize: 16 }}>See also the <Link to="/privacy" style={{ color: "inherit" }}>Privacy Policy</Link>.</p>
    </LegalPage>
  );
}

export function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        This explains what {SITE} (a private book-club website and Discord bot run by an individual, “the Admin”) collects about you, why,
        and what you can do about it. The short version: we only use your Discord name and picture to log you in, we store what you choose
        to add, there’s no advertising or tracking, and we don’t sell data.
      </p>

      <H>What we collect</H>
      <p><strong>From Discord when you log in</strong> (we only ask for the basic “identify” permission):</p>
      <UL items={[
        "your Discord user ID, username, display name and avatar link.",
        "We do not receive your email, your messages, your friends, or the list of servers you’re in.",
      ]} />
      <p><strong>What you add to the site or bot:</strong></p>
      <UL items={[
        "profile details you set: display name, bio, colour theme, (optionally) a yearly reading goal, and (optionally) a private list of content you’d rather avoid. Only you can see that list; it is never shown on your profile or to other members.",
        "books you add (including cover images you upload), your ratings and reviews, reading status, pages and finish dates, “did not finish” reasons, Book of the Month nominations and votes.",
        "scores you log for the club’s daily games, if you use those commands.",
      ]} />
      <p><strong>Technical information:</strong></p>
      <UL items={[
        "a login token stored in your browser (about 30 days) and a few preferences, such as which trigger warnings you’ve hidden. Clearing site data or signing out removes them.",
        "a short-lived cookie used only during Discord login to prevent forged logins.",
        "your device may cache the app’s files so it works as an installable app.",
        "our hosting providers keep ordinary server logs (such as IP address and request times) for security and troubleshooting.",
      ]} />
      <p>There are no analytics, advertising or tracking tools on the site.</p>

      <H>How it’s used</H>
      <UL items={[
        "to log you in and run the site: libraries, reviews, reading lists, nominations, profiles and stats.",
        "to check, when you log in and from time to time when you open the app, that you are still a member of the club’s Discord server. If you’ve left, access stops. (This asks Discord whether your account is in the server; nothing else about your account is read.)",
        "to show your name, avatar, reviews, reading progress and scores to other logged-in club members.",
        "to post club activity in Discord, such as new reviews, new books, Book of the Month, weekly and year-end summaries and game leaderboards.",
      ]} />
      <p>Nothing on the site is visible to people who aren’t logged-in members, but Discord posts are visible to everyone who can see that channel.</p>

      <H>Who handles your data</H>
      <p>We use these services to run the site. Each receives only what it needs:</p>
      <UL items={[
        "Discord — login, the bot, and posts in the server.",
        "Vercel — hosting for the website and API.",
        "Neon — the database that stores the information above.",
        "Cloudinary — storage for cover images you upload.",
        "Open Library and Google Books — book search. Your search words (and ISBNs during a Goodreads import) are sent to look up book details; they don’t receive your identity from us.",
        "cron-job.org — triggers the scheduled summaries; it handles no personal data.",
      ]} />
      <p>Importing from Goodreads happens in your browser: only the books you select are sent to us, and the rest of the file is never uploaded.</p>
      <p>These providers may process data in other countries, including the United States. We don’t sell your information or share it for advertising.</p>

      <H>Keeping and deleting your data</H>
      <p>
        Your data is kept while you’re a member (leaving the Discord server ends your access but doesn’t delete anything on its own). If you delete your account, ask to be removed, or the Admin removes you, your account, reviews, reading progress,
        nominations, votes and game scores are deleted from the database. Books you added stay in the library but are no longer linked to you.
        Anything already posted in Discord stays there until it’s deleted in Discord; ask the Admin and they’ll remove what they can.
      </p>

      <H>Your choices</H>
      <UL items={[
        "edit or clear your display name, bio and reading goal on your profile at any time.",
        "download a copy of everything stored about you from the “Your data” section at the bottom of your profile.",
        "delete your account yourself from the same place, or ask the Admin to.",
        "ask the Admin for a correction.",
        "sign out to clear your login from that device.",
        "stop the site’s access to your Discord account any time in Discord → Settings → Authorized Apps.",
      ]} />

      <H>Security</H>
      <p>
        Traffic is encrypted (HTTPS), logins use signed tokens, and members only see other members’ data. No online service can be perfectly
        secure, so please don’t put anything in a review or bio that you wouldn’t want the club to see.
      </p>

      <H>Age</H>
      <p>This site is for adults (18+) only. If we learn that someone under 18 has an account, it will be removed.</p>

      <H>Changes</H>
      <p>If this policy changes, the date at the top will change too. Significant changes will be announced in the club’s Discord server.</p>

      <H>Contact</H>
      <p>For any privacy question or request, message the Admin (Zedd) on the club’s Discord server.</p>
      <p style={{ fontSize: 16 }}>See also the <Link to="/terms" style={{ color: "inherit" }}>Terms of Service</Link>.</p>
    </LegalPage>
  );
}
