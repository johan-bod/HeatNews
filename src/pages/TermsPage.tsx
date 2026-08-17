import LegalLayout from '@/components/LegalLayout';

export default function TermsPage() {
  return (
    <LegalLayout title="Terms of Service" updated="17 August 2026">
      <section>
        <h2>The service</h2>
        <p>
          HeatStory visualizes global news coverage: a live globe of stories, coverage-heat
          clustering, credibility indicators, and investigation tools. News content is
          aggregated from third-party publishers; headlines and summaries link to the
          original articles, which remain the property of their publishers.
        </p>
      </section>

      <section>
        <h2>Accounts</h2>
        <p>
          Signing in requires a Google account. You are responsible for activity under your
          account. You can delete your account at any time from the account menu.
        </p>
      </section>

      <section>
        <h2>Subscriptions</h2>
        <p>
          Paid plans (Pro, Team, Newsroom) are billed by Stripe on a monthly or yearly cycle
          and renew automatically until cancelled. You can cancel any time from "Manage
          subscription" in the account menu; access continues until the end of the paid
          period. EU consumers: by starting a subscription you request immediate provision of
          the digital service; statutory withdrawal rights are otherwise unaffected.
        </p>
      </section>

      <section>
        <h2>Acceptable use</h2>
        <ul>
          <li>No scraping, reselling, or bulk redistribution of the aggregated data.</li>
          <li>No attempts to bypass quotas, authentication, or rate limits.</li>
          <li>No use of the service to infringe publishers' rights — read articles at their source.</li>
        </ul>
      </section>

      <section>
        <h2>Content and accuracy</h2>
        <p>
          Coverage heat, credibility tiers, gap analysis, and translations are automated
          editorial signals, provided "as is" for orientation — not statements of fact about
          any publisher, nor professional advice. Verify anything important against the
          original sources.
        </p>
      </section>

      <section>
        <h2>Liability</h2>
        <p>
          The service is provided without warranty of availability or fitness for a
          particular purpose. To the extent permitted by law, our liability is limited to the
          amount you paid us in the twelve months preceding the claim. Nothing in these terms
          limits liability that cannot be limited by law.
        </p>
      </section>

      <section>
        <h2>Governing law</h2>
        <p>
          These terms are governed by French law. Consumers retain any mandatory protections
          of their country of residence.
        </p>
      </section>

      <section>
        <h2>Contact</h2>
        <p>
          Questions about these terms: <a href="mailto:contact@heatstory.app">contact@heatstory.app</a>.
        </p>
      </section>
    </LegalLayout>
  );
}
