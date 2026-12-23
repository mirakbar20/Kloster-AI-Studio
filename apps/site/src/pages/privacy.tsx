import { TextPage } from "../components/layout";
import { formatDate, type SiteConfig } from "../site";
import { Email } from "./information";

export function PrivacyPage({ site }: { site: SiteConfig }) {
  return (
    <TextPage title="Privacy policy" intro={`Last updated: ${formatDate(site.privacyUpdated)}`}>
      <p>
        This policy explains what happens to your data when you visit{" "}
        {site.url ? new URL(site.url).host : "this website"} and when you use the desktop app
        Kloster AI Studio. The two are very different, so they have separate parts.
      </p>

      <h2>In short</h2>
      <ul>
        <li>The website has no accounts, no forms, and no visitor statistics.</li>
        <li>
          Guide pages show ads from Google. Google and its partners use cookies for them. You can
          switch off personalized ads.
        </li>
        <li>The app has no ads and sends nothing to us.</li>
      </ul>

      <h2>Who is responsible</h2>
      <p>
        {site.operatorName ?? "The maintainer of Kloster AI Studio"} is responsible for this website
        and for the data described here. You can reach us at <Email site={site} />.
      </p>

      <h2>What we collect on the website</h2>
      <h3>Technical data</h3>
      <p>
        When your browser asks for a page, it sends your IP address, the type of browser and system,
        the address of the page, the page you came from, and the time. The server needs this to
        answer. An IP address can count as personal data.
      </p>
      <p>
        The pages are delivered by{" "}
        {site.hosting ? (
          <>
            {site.hosting.name} (<a href={site.hosting.privacyUrl}>privacy policy</a>)
          </>
        ) : (
          "our hosting provider"
        )}
        , which may keep this data for a short time to run the service and to stop attacks. We do
        not use it to find out who you are.
      </p>
      <h3>Messages that you send us</h3>
      <p>
        If you write to us, we get your email address, your name if you give it, and the content of
        your message. We use them to answer you. We delete the message at the latest twelve months
        after the matter is closed, unless the law requires us to keep it longer.
      </p>
      <h3>What we do not collect</h3>
      <p>
        We do not use Google Analytics or another statistics service. We have no newsletter, and we
        do not build profiles of visitors.
      </p>

      <h2>Cookies and web beacons</h2>
      <p>
        A cookie is a small file that a website stores in your browser. A web beacon is a tiny image
        or a piece of code that reports that a page was opened. Browsers can also keep similar data
        in local storage.
      </p>
      <p>
        Our own pages set no cookies. The ads from Google on the guide pages use cookies, web
        beacons, IP addresses, and other identifiers, as described next. You can delete and block
        cookies in the settings of your browser. The site works without them.
      </p>

      <h2>Ads from Google AdSense</h2>
      <p>We use Google AdSense to show ads and to pay for this site. This means the following:</p>
      <ul>
        <li>
          Third-party vendors, including Google, use cookies to serve ads based on your earlier
          visits to this website or other websites.
        </li>
        <li>
          Google&apos;s use of advertising cookies enables it and its partners to serve ads to you
          based on your visit to this site and other sites on the internet.
        </li>
        <li>
          When ads are shown, third parties may place and read cookies in your browser, or use web
          beacons and IP addresses to collect information.
        </li>
        <li>
          Ads that are not personalized also use cookies, for example to limit how often you see the
          same ad, to count views, and to stop fraud.
        </li>
      </ul>
      <p>
        Google explains{" "}
        <a href="https://policies.google.com/technologies/partner-sites">
          how it uses information from sites that use its services
        </a>{" "}
        and publishes a{" "}
        <a href="https://support.google.com/adsense/answer/9012903">
          list of the ad technology providers
        </a>{" "}
        that it works with.
      </p>

      <h3>How to switch off personalized ads</h3>
      <ul>
        <li>
          For Google: <a href="https://myadcenter.google.com/">My Ad Center</a> or{" "}
          <a href="https://www.google.com/settings/ads">Google Ads Settings</a>
        </li>
        <li>
          For other companies: <a href="https://www.aboutads.info/choices/">aboutads.info</a> in the
          United States and <a href="https://www.youronlinechoices.eu/">youronlinechoices.eu</a> in
          Europe
        </li>
      </ul>
      <p>You will still see ads, but they are not chosen from your earlier visits.</p>

      <h3>Your consent in the EEA, the United Kingdom, and Switzerland</h3>
      <p>
        If you are in one of these places, a message from Google&apos;s consent tool asks for your
        choice before ads use cookies for personalized advertising. You can say no. To change your
        choice later, use the link &quot;Privacy and cookie settings&quot; at the bottom of a page
        with ads.
      </p>

      <h2>Why we may use this data</h2>
      <ul>
        <li>
          <strong>Your consent:</strong> cookies and personal data for personalized ads, where the
          law asks for consent. You can withdraw it at any time.
        </li>
        <li>
          <strong>Our legitimate interest:</strong> delivering the pages, keeping them safe, and
          answering your messages.
        </li>
        <li>
          <strong>The law:</strong> when we have to keep or hand over data.
        </li>
      </ul>

      <h2>Who receives data</h2>
      <p>
        The hosting provider, our email provider, Google, and the advertising partners of Google
        receive data as described above. We give data to authorities if the law requires it. We do
        not sell your data for money.
      </p>
      <p>
        Some of these companies work in other countries, including the United States. Data
        protection there can differ from the rules in your country. Their privacy policies describe
        the safeguards that they use for such transfers.
      </p>

      <h2>Your rights</h2>
      <p>Wherever you live, you can ask us:</p>
      <ul>
        <li>which data we have about you, and to give you a copy</li>
        <li>to correct data that is wrong</li>
        <li>to delete your data</li>
        <li>to limit how we use it, or to stop using it</li>
        <li>to give it to you in a form that another service can read</li>
      </ul>
      <p>
        Write to <Email site={site} />. We answer within one month and do not charge for it. We may
        ask for a detail that proves that the data is yours. You can also complain to the data
        protection authority of your country. For data that Google holds, use the settings of your
        Google account, because we have no access to it.
      </p>

      <h3>California and other US states</h3>
      <p>
        Some US laws, such as the CCPA in California, treat the use of cookies for personalized ads
        as &quot;selling&quot; or &quot;sharing&quot; personal information, even when no money is
        paid for the data. You have the right to say no to this. Use the choice that is offered with
        the ads or the links in the part &quot;How to switch off personalized ads&quot;, or write to
        us. You also have the right to know, correct, and delete your data. We never treat you worse
        because you use these rights.
      </p>

      <h2>Children</h2>
      <p>
        This site is for adults and young people who write software. It is not made for children
        under 16, and we do not knowingly collect their data. If a child has sent us personal data,
        tell us and we will delete it.
      </p>

      <h2>The desktop app</h2>
      <p>
        Kloster AI Studio works without an account. It shows no ads and uses no advertising cookies.
        It sends no usage statistics or crash reports to us.
      </p>
      <ul>
        <li>
          <strong>On your computer:</strong> chats, proposed changes, and command output are in a
          local database that is not encrypted. While a run is open, the database also holds the
          working notes that the provider expects back; they are deleted when the run ends. Your
          provider keys are in the credential store of your system.
        </li>
        <li>
          <strong>To your AI provider:</strong> when you send a task, the app sends your message and
          the parts of your project that it needs directly to the provider that you connected. The
          privacy policy of that provider applies.
        </li>
        <li>
          <strong>To GitHub:</strong> an app from our installer asks GitHub for the newest version
          when it opens and every 12 hours. GitHub receives your IP address with this request, and
          nothing about your projects, your version, or your system. You can turn this off in the
          settings of the app. If you choose to update, the app downloads the new version from
          GitHub. The{" "}
          <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">
            privacy statement of GitHub
          </a>{" "}
          applies.
        </li>
        <li>
          <strong>To us:</strong> nothing. We cannot see your projects, chats, or keys, so we also
          cannot delete them for you.
        </li>
      </ul>
      <p>
        The guide <a href="/guides/what-leaves-your-computer/">See what leaves your computer</a>{" "}
        lists everything and shows how to delete it.
      </p>

      <h2>Links to other websites</h2>
      <p>
        We link to other sites, for example GitHub. When you follow a link, the privacy policy of
        that site applies.
      </p>

      <h2>Changes to this policy</h2>
      <p>
        We change this page when the site, the app, or the law changes. The date at the top shows
        when we did it last. If a change is important for your rights, we say so at the top of the
        page.
      </p>
    </TextPage>
  );
}
