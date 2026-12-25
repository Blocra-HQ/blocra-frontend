import { Link } from "react-router-dom";
import { Page } from "@/components/layout/Page";

// Plain-language privacy policy and terms. Keep these in step with what the
// backend actually stores (blocra-backend: users, sessions, projects, sources).

const UPDATED = "25 December 2026";
const CONTACT = "https://github.com/Blocra-HQ/blocra-frontend/issues";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="space-y-2 text-[15px] leading-7 text-muted-foreground">{children}</div>
    </section>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Page title={title} subtitle={`Last updated ${UPDATED}`}>
      <article className="max-w-3xl space-y-8 pb-12">{children}</article>
    </Page>
  );
}

export function Privacy() {
  return (
    <Shell title="Privacy">
      <Section title="What we collect">
        <p>
          You can use most of BlocRA without an account, and then we store nothing about you. If you sign in with
          Google or GitHub, we receive and keep your <strong>name, email address and profile photo</strong> from that
          provider, and a link between your account and the provider. We never see your Google or GitHub password.
        </p>
        <p>
          With an account we also store what you create: saved queries, dashboards, projects, data sources you
          connect, API keys you make (only a hash of each key), Proof Reports and your answer to the optional
          sign-up question. Passwords or tokens for data sources are encrypted before they are stored.
        </p>
      </Section>
      <Section title="How we use it">
        <p>
          Only to run BlocRA for you: to sign you in, show you your own work and send a report by email when you ask.
          We don't sell your data, show ads or use third-party tracking.
        </p>
      </Section>
      <Section title="Cookies">
        <p>
          Signing in sets a session cookie and a CSRF cookie, both needed for the account to work. Your light or dark
          setting is kept in your browser's local storage. There are no advertising or tracking cookies.
        </p>
      </Section>
      <Section title="Who else sees it">
        <p>
          Our hosting providers store the data on our behalf. When you ask the AI analyst a question, the question
          and the relevant data go to the AI model the server is set up with. Proof Reports you choose to publish are
          recorded on a public blockchain and can't be removed from it.
        </p>
      </Section>
      <Section title="Your choices">
        <p>
          You can unlink a sign-in method or delete your account in <Link to="/app/settings" className="text-link underline underline-offset-2">Settings</Link>.
          Deleting the account removes your profile, sign-in links, saved queries, dashboards, projects and photo for
          good. Reports already published on-chain stay there.
        </p>
      </Section>
      <Section title="Contact">
        <p>
          Questions or requests: <a href={CONTACT} className="text-link underline underline-offset-2" target="_blank" rel="noreferrer">open an issue on GitHub</a>.
        </p>
      </Section>
    </Shell>
  );
}

export function Terms() {
  return (
    <Shell title="Terms">
      <Section title="Using BlocRA">
        <p>
          BlocRA is an analytics tool for public ledger data. You may use it for any lawful purpose. Don't try to break
          it, overload it, get at other people's data, or use it to harm others.
        </p>
      </Section>
      <Section title="Your account and data">
        <p>
          You are responsible for what you do with your account and for the data sources you connect. You keep
          ownership of your queries, dashboards and reports. Keep your API keys secret; you can revoke them at any time.
        </p>
      </Section>
      <Section title="No advice, no warranty">
        <p>
          Figures come from public ledgers and your own sources and may be incomplete or delayed. Nothing in BlocRA is
          financial, legal or tax advice. The service is provided as is, without warranty, and may change or stop.
        </p>
      </Section>
      <Section title="Privacy">
        <p>
          How we handle personal data is described in the <Link to="/privacy" className="text-link underline underline-offset-2">privacy policy</Link>.
        </p>
      </Section>
      <Section title="Contact">
        <p>
          <a href={CONTACT} className="text-link underline underline-offset-2" target="_blank" rel="noreferrer">Open an issue on GitHub</a>.
        </p>
      </Section>
    </Shell>
  );
}
