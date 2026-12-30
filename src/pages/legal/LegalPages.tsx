import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAccount } from '../../account/AccountContext';
import { PagedFlow, Screen } from '../../components/paged';
import { MEMBER_PERKS } from '../AccountPage';
import { LEGAL_UPDATED, MEMBERSHIP_PERIOD, MEMBERSHIP_PRICE, REFUND_DAYS, SELLER, SITE_NAME, SITE_URL } from './seller';

/** A seller detail, or a red mark while it is still missing in seller.ts. */
function S({ k }: { k: keyof typeof SELLER }) {
  const v = SELLER[k];
  if (v) return k === 'email' ? <a href={`mailto:${v}`}>{v}</a> : <>{v}</>;
  return <span className="legal-missing">[missing: {k}]</span>;
}

function LegalPage({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <Screen className="site-screen legal" head={(
      <header>
        <h1>{title}</h1>
        {lead && <p className="lead">{lead}</p>}
      </header>
    )}>
      <PagedFlow label={title} id="legal" col={340} gap={36} maxCols={2} className="legal-body">{children}</PagedFlow>
    </Screen>
  );
}

const GUMROAD = <>Payments are taken by Gumroad, which runs the checkout, takes the card payment and adds any sales tax or VAT due. You don't need a Gumroad account; Gumroad asks for your email to send receipts.</>;
const OLD_PAYPAL = <>Memberships started through PayPal before we moved to Gumroad keep running through PayPal.</>;
const CANCEL = <>Cancel any time from Manage membership in your latest Gumroad receipt email (for a PayPal membership: under Account, Cancel membership, or in your PayPal account under Automatic payments)</>;

export function PricingPage() {
  const { user, entitled, billing } = useAccount();
  return (
    <LegalPage title="Pricing" lead="Every guide and tool on the site is free. A membership adds a few extras and keeps the site running.">
      <div className="pricing-grid">
        <div className="pricing-card">
          <h2>Free</h2>
          <p className="pricing-price">$0</p>
          <ul>
            <li>All game guides: civilizations, units, champions, items, runes, pets, mounts and skills</li>
            <li>Matchup and counter advisors</li>
            <li>Forge Master PvP: see if you would beat an opponent, with your build kept in this browser</li>
            <li>A free account: one username and PIN for every game</li>
          </ul>
        </div>
        <div className="pricing-card member">
          <h2>Member</h2>
          <p className="pricing-price">{MEMBERSHIP_PRICE}<span> every {MEMBERSHIP_PERIOD}</span></p>
          {!!billing.trialDays && <p className="pricing-trial">First {billing.trialDays} days free</p>}
          <ul>
            <li>Everything in Free</li>
            {MEMBER_PERKS.map((p) => <li key={p}>{p}</li>)}
          </ul>
          {user?.member
            ? <p className="muted small">You're a member. Thank you!</p>
            : <Link to="/account" className="btn btn-primary">{!billing.enabled ? 'Memberships open soon' : billing.trialDays && !user?.subscription ? `Start the ${billing.trialDays}-day free trial` : 'Become a member'}</Link>}
          {!billing.enabled && entitled && <p className="muted small">Until memberships open, member features are free for everyone.</p>}
        </div>
      </div>
      <h2>Good to know</h2>
      <ul>
        {!!billing.trialDays && <li>The free trial lasts {billing.trialDays} days, once per person. Checkout asks for a card but takes nothing until the trial ends; Gumroad emails you two days before. Cancel before then and you pay nothing.</li>}
        <li>Billed once every {MEMBERSHIP_PERIOD} and renews on its own until you cancel. Gumroad emails you a reminder before each renewal. Cancel any time from Manage membership in your Gumroad receipt email (<Link to="/account">your account</Link> says how); you keep member features until the end of the {MEMBERSHIP_PERIOD} you paid for.</li>
        <li>Not happy? Get a full refund within {REFUND_DAYS} days of any payment. See the <Link to="/refunds">refund policy</Link>.</li>
        <li>Prices are in US dollars. The checkout may show the price in your own currency; your bank may convert it at its own rate.</li>
        <li>{GUMROAD} Gumroad emails you a receipt for each payment.</li>
      </ul>
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage title="Terms of Service" lead={`Last updated ${LEGAL_UPDATED}.`}>
      <h2>1. Who we are</h2>
      <p>
        {SITE_NAME} ({SITE_URL}, "the site") is run by <S k="legalName" />, <S k="address" /> ("we", "us"). When you use the site or buy a
        membership, your agreement is with <S k="legalName" />. You can reach us at <S k="email" />.
      </p>
      <h2>2. Agreeing to these terms</h2>
      <p>By using the site you agree to these terms. If you don't agree, please don't use the site. If you keep using it after we change them, you agree to the new terms.</p>
      <h2>3. What the site is</h2>
      <p>
        {SITE_NAME} is an unofficial fan project with guides and tools for video games. It is not made, endorsed or supported by the makers of those
        games. Game names, images and other game content belong to their owners. Game information can be incomplete, out of date or wrong, and
        tools such as matchup advisors and fight simulations give estimates, not guarantees.
      </p>
      <h2>4. Your account</h2>
      <ul>
        <li>An account is a username and a 6-digit PIN. We don't ask for an email address, so we can't reset a forgotten PIN or prove who owns an account.</li>
        <li>Keep your PIN secret and don't reuse one you use elsewhere. You are responsible for what happens under your account.</li>
        <li>Pick a username that isn't offensive, misleading or someone else's trademark. We may remove usernames that are.</li>
        <li>You can delete your account at any time from the account page.</li>
      </ul>
      <h2>5. Rules of use</h2>
      <p>You must not:</p>
      <ul>
        <li>use the site for anything unlawful, or to defraud, mislead or spam anyone;</li>
        <li>infringe anyone's intellectual property or other rights;</li>
        <li>interfere with the site's security or running: upload malware, probe or test for weaknesses, get around rate limits or lockouts, guess other people's PINs, or create accounts automatically;</li>
        <li>scrape or copy the site in bulk with automated tools.</li>
      </ul>
      <h2>6. Membership and payments</h2>
      <ul>
        <li>{GUMROAD} Gumroad's own <a href="https://gumroad.com/terms" target="_blank" rel="noopener noreferrer">terms</a> also cover how you pay. {OLD_PAYPAL}</li>
        <li>The membership costs {MEMBERSHIP_PRICE} every {MEMBERSHIP_PERIOD} in US dollars, plus any sales tax or VAT, shown at checkout before you pay. It is paid in advance.</li>
        <li>It renews automatically every {MEMBERSHIP_PERIOD} until you cancel. {CANCEL}; you keep member features until the end of the period you paid for, and you won't be charged again.</li>
        <li>If checkout offers a free trial, it lasts 7 days and you can take it once. You give a card to start it, nothing is charged during it, and the first payment is taken when it ends unless you cancel before then. If you cancel during it, you keep member features until it ends.</li>
        <li>If a payment fails, Gumroad may retry it. If it keeps failing, the membership ends.</li>
        <li>A membership belongs to the site account it was bought for, so start it from the Account page while signed in.</li>
        <li>If we change the price, the new price applies from your next renewal after we've given you at least 30 days' notice on the site. You can cancel before it applies.</li>
        <li>Refunds are covered by our <Link to="/refunds">refund policy</Link>.</li>
        <li>We may change or improve member features. If we remove the main ones, we'll tell you and refund the unused part of the period you paid for on request.</li>
      </ul>
      <h2>7. Ownership</h2>
      <p>
        The site, its code, design and our own text belong to us. Game content belongs to its owners. You may use the site for your own,
        non-commercial use. Builds and other data you save stay yours; you let us store and show them to you so the site can work.
      </p>
      <h2>8. No guarantee</h2>
      <p>The site is provided "as is". We work to keep it running and accurate, but we don't promise that it will always be available, uninterrupted, error-free or that your saved data will never be lost.</p>
      <h2>9. Our liability</h2>
      <p>
        As far as the law allows, we are not liable for indirect or consequential losses, and our total liability to you is limited to what you paid
        us in the 12 months before the claim. Nothing in these terms limits liability that the law does not allow to be limited, or your rights
        as a consumer.
      </p>
      <h2>10. Suspension and termination</h2>
      <p>
        We may suspend or close an account, or end a membership, if there is a serious or repeated breach of these terms, non-payment, or a
        security or fraud risk. Where it is fair to, we'll refund the unused part of a paid period. You can stop using the site and delete your
        account at any time.
      </p>
      <h2>11. Law</h2>
      <p>These terms are governed by the law of <S k="country" />. If you are a consumer, you also keep the protections of the law where you live.</p>
      <h2>12. Contact</h2>
      <p>Questions about these terms: <S k="email" />.</p>
    </LegalPage>
  );
}

export function PrivacyPage() {
  return (
    <LegalPage title="Privacy Notice" lead={`Last updated ${LEGAL_UPDATED}. We collect as little as we can: no email, no ads, no tracking.`}>
      <h2>Who is responsible</h2>
      <p>
        <S k="legalName" />, <S k="address" />, runs {SITE_NAME} ({SITE_URL}) and is the controller of the personal data described here.
        For anything about your data, write to <S k="email" />.
      </p>
      <h2>What we collect and why</h2>
      <table className="legal-table">
        <thead><tr><th>Data</th><th>Why</th><th>Legal basis</th></tr></thead>
        <tbody>
          <tr><td>Account: your username, your PIN (stored only as a salted, one-way hash), when the account was made, wrong-PIN counts and lock times</td><td>To give you an account and protect it from PIN guessing</td><td>Contract; legitimate interests (security)</td></tr>
          <tr><td>Data you save, such as your Forge Master build</td><td>To keep it for you on every device</td><td>Contract</td></tr>
          <tr><td>Membership: Gumroad's subscription ID, sale ID and license key (or, for a membership started through PayPal, PayPal's subscription ID), the membership status and its renewal or end date</td><td>To know who is a member</td><td>Contract</td></tr>
          <tr><td>Feedback you send with the Feedback button: your message, its category, the game and page you sent it from, the time, any reply address you choose to add, and your username only if you tick the box to include it. Your IP address is not stored with it.</td><td>To read and answer feedback and improve the site</td><td>Legitimate interests; consent for the optional reply address</td></tr>
          <tr><td>IP address, held only in the server's memory for up to 24 hours</td><td>Rate limits and lockouts against abuse</td><td>Legitimate interests (security)</td></tr>
          <tr><td>Web server logs: IP address, time and the page asked for</td><td>Security and fixing problems</td><td>Legitimate interests</td></tr>
        </tbody>
      </table>
      <p>We never receive your card or bank details. Gumroad collects your email and payment details at checkout under its own privacy policy. Gumroad tells our server the buyer's email with each payment, but the server doesn't store it. We can see the buyer's name and email in our Gumroad account, and use them only to handle that payment, refunds and disputes.</p>
      <h2>Who we share it with</h2>
      <ul>
        <li><strong>Gumroad</strong>, which takes membership payments, gets your username with your purchase (in the checkout link) so we know whose membership it is. See <a href="https://gumroad.com/privacy" target="_blank" rel="noopener noreferrer">Gumroad's privacy policy</a>.</li>
        <li><strong>PayPal</strong>, for memberships started through PayPal, has your username with that subscription. See <a href="https://www.paypal.com/myaccount/privacy/privacyhub" target="_blank" rel="noopener noreferrer">PayPal's privacy notice</a>.</li>
        <li><strong>Our hosting provider</strong>, which runs the server in <S k="hostingCountry" />.</li>
        <li><strong>Notifications:</strong> a copy of new feedback may be sent to a private chat channel only the site owner reads, so it is seen quickly.</li>
        <li><strong>Image hosts:</strong> some game images load from other websites, which see your IP address and browser details like any website you visit.</li>
        <li>Professional advisers or authorities, if the law requires it.</li>
      </ul>
      <p>We don't sell your data and don't use it for advertising.</p>
      <h2>Cookies and storage on your device</h2>
      <ul>
        <li>One cookie, <code>sgg_session</code>, keeps you signed in for up to 30 days. It is strictly necessary, so there is no consent banner.</li>
        <li>Your browser's local storage keeps the last game you opened and your Forge Master build, test piece and PvP opponent, so they're there next time. They stay on your device until you clear them.</li>
        <li>The site loads no payment scripts: becoming a member opens Gumroad's own checkout page in a new tab, which has its own cookies.</li>
        <li>No analytics, advertising or tracking cookies.</li>
      </ul>
      <h2>How long we keep it</h2>
      <ul>
        <li>Account, saved data and membership status: until you delete the account. Deleting it removes them from the server at once; backup copies are overwritten within 30 days.</li>
        <li>Feedback: up to 12 months, or sooner if you ask us to delete it. It isn't removed when you delete your account, because it isn't linked to it; write to us with the message's date and we'll delete it.</li>
        <li>Server memory used for rate limits: up to 24 hours. Web server logs: up to 14 days.</li>
        <li>Payment records in our Gumroad and PayPal accounts are kept for as long as the law requires.</li>
      </ul>
      <h2>Your rights</h2>
      <p>
        Depending on where you live, you can ask to see, correct, delete or take a copy of your data, object to or restrict how we use it, and
        complain to your data protection authority. You can delete your account and everything saved under it yourself from the account page.
        For anything else, write to <S k="email" /> with your username; we answer within one month. Because accounts have no email, we may ask
        you to prove the account is yours by signing in.
      </p>
      <h2>Transfers</h2>
      <p>
        Your data is kept on our server in <S k="hostingCountry" />. Gumroad and PayPal may handle payment data in other countries under their own safeguards.
        Where data leaves the UK or EEA, it is protected by an adequacy decision or standard contractual clauses.
      </p>
      <h2>Security</h2>
      <p>PINs are stored only as salted scrypt hashes, sign-in cookies are signed and HTTP-only, the site is served over HTTPS, and wrong PINs are limited to stop guessing.</p>
      <h2>Children</h2>
      <p>The site isn't aimed at children under 13. To buy a membership you must be old enough to pay online where you live, or have a parent's permission.</p>
      <h2>Changes</h2>
      <p>If we change this notice, we'll update the date at the top and, for important changes, say so on the site.</p>
    </LegalPage>
  );
}

export function RefundsPage() {
  return (
    <LegalPage title="Refund Policy" lead={`Last updated ${LEGAL_UPDATED}.`}>
      <h2>{REFUND_DAYS}-day refunds</h2>
      <p>
        If you're not happy with your membership, you can get a full refund of any payment, the first one or a renewal, within {REFUND_DAYS} days
        of that payment. You don't need to give a reason.
      </p>
      <h2>How to ask</h2>
      <ul>
        <li>Write to <S k="email" /> with your username and the date of the payment, or use the Feedback button with your username included.</li>
      </ul>
      <p>Refunds are made through Gumroad (or PayPal, for a PayPal membership) and go back to the card or account you paid with. Your bank may take a few days to show it.</p>
      <h2>After a refund</h2>
      <p>A refunded payment ends the membership time it paid for, and the membership is cancelled so you aren't charged again.</p>
      <h2>Cancelling</h2>
      <p>
        {CANCEL}. You keep member features until the end of the period you've paid for, and you
        won't be charged again. After {REFUND_DAYS} days a payment isn't refunded, but it always buys you the full period.
      </p>
      <h2>Your legal rights</h2>
      <p>This policy doesn't affect your rights as a consumer under the law where you live. {GUMROAD}</p>
    </LegalPage>
  );
}
