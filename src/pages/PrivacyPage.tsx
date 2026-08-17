import LegalLayout from '@/components/LegalLayout';

export default function PrivacyPage() {
  return (
    <LegalLayout title="Privacy Policy" updated="17 August 2026">
      <section>
        <h2>Who we are</h2>
        <p>
          HeatStory ("we", "us") is a news-coverage visualization service. For any privacy
          question or request, contact <a href="mailto:contact@heatstory.app">contact@heatstory.app</a>.
        </p>
      </section>

      <section>
        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Account data</strong> — when you sign in with Google via Firebase
            Authentication, we receive your name, email address, and Google account
            identifier. We do not receive your Google password.
          </li>
          <li>
            <strong>Preferences and usage state</strong> — topics and locations you pick,
            saved stories, watch rules, alerts, custom source feeds, and daily fetch
            counters, stored in Firebase (Google Cloud) and in your browser's local storage.
          </li>
          <li>
            <strong>Billing data</strong> — subscriptions are processed by Stripe. Your card
            details go directly to Stripe and never touch our servers; we store only your
            Stripe customer/subscription identifiers and your plan status.
          </li>
          <li>
            <strong>Server logs</strong> — our hosting provider (Vercel) records standard
            request logs (IP address, user agent, timestamps) for security and abuse
            prevention.
          </li>
        </ul>
        <p>We do not run advertising trackers, sell personal data, or build advertising profiles.</p>
      </section>

      <section>
        <h2>Local storage</h2>
        <p>
          The app caches news articles, translations, preferences, and quota counters in your
          browser's local storage so the app loads fast and works within API budgets. This
          data stays on your device; clearing your browser storage removes it. We use only
          storage that is necessary for the service to function — no third-party advertising
          cookies.
        </p>
      </section>

      <section>
        <h2>Third-party services</h2>
        <ul>
          <li><strong>Firebase / Google Cloud</strong> — authentication and data storage.</li>
          <li><strong>Stripe</strong> — payments and subscription management.</li>
          <li><strong>NewsData.io</strong> — news article sourcing (server-side; your identity is not shared).</li>
          <li><strong>DeepL</strong> — headline translation (article text only; sent server-side).</li>
          <li><strong>Google Fonts, OpenStreetMap tiles, unpkg (map data), RSSHub</strong> — static assets and feeds your browser fetches directly; those services see your IP address as with any web resource.</li>
        </ul>
      </section>

      <section>
        <h2>Your rights</h2>
        <p>
          Under the GDPR you can access, correct, export, or delete your personal data. You
          can delete your account and its data yourself at any time from the account menu
          ("Delete account"), which removes your Firebase profile and stored preferences.
          Stripe retains billing records as required by accounting law. For anything else,
          email <a href="mailto:contact@heatstory.app">contact@heatstory.app</a> — we respond
          within 30 days.
        </p>
      </section>

      <section>
        <h2>Data retention</h2>
        <p>
          Account data is kept while your account exists. Cached news data expires
          automatically (hours to days). Server logs are retained per Vercel's standard
          retention. Deleted accounts are removed immediately from our database.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>
          We will update this page when our practices change and adjust the date above.
          Material changes will be announced in the app.
        </p>
      </section>
    </LegalLayout>
  );
}
