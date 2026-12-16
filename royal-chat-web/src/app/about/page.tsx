import type { Metadata } from "next";
import "./about.css";

// The public home page. Visitors who aren't signed in see it at "/" (see next.config.ts); members see the app there.
const title = "Royal Chat — messaging, voice and video calls";
const description = "Chat, call, go live and share posts with friends, family, communities and customers. Sign up with your phone number or email.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "Royal Chat", url: "/", title, description, images: [{ url: "/og.png", width: 1200, height: 630, alt: title }] },
  twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
};

const FEATURES: [string, string][] = [
  ["Private messaging", "Send text, voice notes, photos, videos and files, one to one or in groups. You can turn on end-to-end encryption for a chat, so only the people in it can read the new messages."],
  ["Voice and video calls", "Call one person, or start a voice or video conference and share the link so others can join."],
  ["Live video", "Go live from your phone or computer. Viewers can comment and send gifts while they watch."],
  ["Posts and stories", "Share words, photos and videos. Friends and members can react, comment and repost, and stories let you share a moment."],
  ["Communities", "Bring a club, church, school, estate or team together in one place, with its own conversations."],
  ["For business", "Show your products and services, answer customers in chat and keep quick replies ready for common questions."],
  ["Radio and Royal AI", "Listen to music while you chat, and ask the Royal AI assistant for help."],
];

const QUESTIONS: [string, string][] = [
  ["How do I join?", "Choose “Create your account”, then sign up with your phone number or with an email address or username."],
  ["Which devices does it work on?", "Royal Chat works in the web browser on phones and computers. There is also an app for Android phones."],
  ["Does it cost anything?", "You can see the plans and what each one includes in Settings after you sign in."],
  ["How do I report a problem or a person?", "You can report a post, a live or an account from inside the app, and block anyone you don't want to hear from."],
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Royal Chat",
  url: "https://royalchat.royalmancloud.com/",
  description,
  applicationCategory: "CommunicationApplication",
  operatingSystem: "Web, Android",
  image: "https://royalchat.royalmancloud.com/og.png",
  publisher: { "@type": "Organization", name: "Royal Chat", url: "https://royalchat.royalmancloud.com/", logo: "https://royalchat.royalmancloud.com/icons/icon-512.png" },
};

// Plain links on purpose: signing in starts with a fresh page load, so "/" then shows the app, not this page.
export default function AboutPage() {
  return (
    <div className="about">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <header className="about-top">
        <span className="about-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={36} height={36} /> Royal Chat
        </span>
        <a className="btn btn-secondary" href="/welcome">Sign in</a>
      </header>

      <main>
        <section className="about-hero">
          <h1>Messaging, calls and live video in one place</h1>
          <p>
            Royal Chat is a messaging app built for the world: private, fast and yours. Keep up with friends and family, run your community and talk to your customers, on your phone or your computer.
          </p>
          <div className="about-actions">
            <a className="btn btn-primary" href="/welcome">Create your account</a>
            <a className="btn btn-secondary" href="/download">Get the Android app</a>
          </div>
        </section>

        <section aria-labelledby="what">
          <h2 id="what">What you can do on Royal Chat</h2>
          <div className="about-grid">
            {FEATURES.map(([name, text]) => (
              <article key={name} className="about-card">
                <h3>{name}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="who">
          <h2 id="who">Who it is for</h2>
          <p>
            Royal Chat is for anyone who wants their conversations, calls and community together: families spread across different towns or countries, students and class groups, clubs and places of worship, creators who want to go live, and small businesses that sell by chatting with their customers.
          </p>
        </section>

        <section aria-labelledby="faq">
          <h2 id="faq">Common questions</h2>
          {QUESTIONS.map(([q, a]) => (
            <div key={q} className="about-q">
              <h3>{q}</h3>
              <p>{a}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="about-foot">
        <a href="/welcome">Sign in or create an account</a>
        <a href="/download">Android app</a>
      </footer>
    </div>
  );
}
