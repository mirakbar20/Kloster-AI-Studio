import { primaryButton, TextPage } from "../components/layout";
import type { SiteConfig } from "../site";
import { formatDate } from "../site";

interface PageProps {
  site: SiteConfig;
}

export function Email({ site }: PageProps) {
  return site.contactEmail ? (
    <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a>
  ) : (
    <em>(the email address will be added before this site goes public)</em>
  );
}

const operator = (site: SiteConfig) => site.operatorName ?? "the maintainer of Kloster AI Studio";

export function DownloadPage({ site }: PageProps) {
  return (
    <TextPage
      title="Get Kloster AI Studio"
      intro={
        site.installerUrl
          ? "Version 0.1.0 for Windows 10 and 11."
          : "There is no public installer yet. You can build the app from its source code today."
      }
    >
      <p>
        <a
          className={`${primaryButton} !text-background !no-underline`}
          href={site.installerUrl ?? "/guides/build-from-source/"}
        >
          {site.installerUrl ? "Download for Windows" : "Build it from source"}
        </a>
      </p>

      <h2>Which systems work</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">System</th>
            <th scope="col">Installer</th>
            <th scope="col">From source</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Windows 10 and 11</td>
            <td>{site.installerUrl ? "Available" : "Works in our tests, not published"}</td>
            <td>Tested</td>
          </tr>
          <tr>
            <td>Ubuntu</td>
            <td>Works in our tests, not published</td>
            <td>Built and started</td>
          </tr>
          <tr>
            <td>macOS</td>
            <td>Works in our tests, not published</td>
            <td>Built and started</td>
          </tr>
        </tbody>
      </table>

      {site.installerUrl ? null : (
        <>
          <h2>Why there is no installer</h2>
          <p>
            Windows checks who signed a program before it starts. Our installer has no signature, so
            Windows would warn you, and you could not tell our file from a copy that somebody
            changed. We will publish it when it is signed. Until then, please do not trust a Kloster
            installer from any other website.
          </p>
        </>
      )}

      <h2>What you need</h2>
      <ul>
        <li>
          A key from OpenAI, Anthropic, or Google Gemini, or a server that is compatible with the
          OpenAI API. <a href="/guides/connect-an-ai-provider/">How to connect a provider</a>
        </li>
        <li>A project folder on your computer. The app does not open remote folders.</li>
        <li>About 5 GB of free space if you build it yourself. The app itself is small.</li>
      </ul>

      <h2>What it costs</h2>
      <p>
        Version 0.1.0 has no price and no account. Your AI provider charges you for what you use, at
        its own prices.
      </p>
    </TextPage>
  );
}

export function AboutPage({ site }: PageProps) {
  return (
    <TextPage
      title="About Kloster AI Studio"
      intro="A desktop app for people who want help from an AI and still want to know what happens to their code."
    >
      <p>
        Coding assistants are fast, and speed makes it easy to stop reading. Kloster AI Studio is
        built around the moment before a change happens. The model can look, plan, and propose. You
        see the result as a change that you can read, and nothing is written until you say so.
      </p>

      <h2>Who makes it</h2>
      <p>
        The app and this website are made by {operator(site)}. The source code is public on{" "}
        <a href={site.repositoryUrl}>GitHub</a>, with the design decisions and the known weaknesses.
        You can read there how each promise on this site is kept.
      </p>

      <h2>How the guides are made</h2>
      <p>
        The guides describe version 0.1.0, and what they say about the app was checked against its
        source code. General advice is kept apart from what the app does, so you can use it with any
        other tool. If you find a mistake, please <a href="/contact/">tell us</a>. We correct the
        text and change the date at the top.
      </p>

      <h2>How this site is paid for</h2>
      <p>
        We show ads from Google on the guide pages. Advertisers do not choose our topics and do not
        see the text before you do. There are no ads in the app. The{" "}
        <a href="/privacy/">privacy policy</a> explains what the ads mean for your data and how to
        switch off personalized ads.
      </p>

      <h2>Names and fonts</h2>
      <p>
        OpenAI, Anthropic, Google Gemini, Windows, macOS, and other names belong to their owners. We
        are not connected to these companies. The site uses the fonts Inter and JetBrains Mono, both
        under the SIL Open Font License.
      </p>
    </TextPage>
  );
}

export function ContactPage({ site }: PageProps) {
  return (
    <TextPage title="Contact" intro="Choose the way that fits what you want to tell us.">
      <h2>A question, a correction, or your data</h2>
      <p>
        Write to <Email site={site} />. Use this address for everything about privacy, for mistakes
        in a guide, and for questions about ads on this site.
      </p>

      <h2>A bug or an idea for the app</h2>
      <p>
        <a href={`${site.repositoryUrl}/issues`}>Open an issue on GitHub</a>. Issues are public, so
        leave out keys, names, and private code. Tell us your system, what you did, what you
        expected, and what happened instead.
      </p>

      <h2>A security problem</h2>
      <p>
        Please do not open a public issue for it. Send it by email, with the steps to repeat the
        problem. We will tell you what we found and when a fix is out.
      </p>
    </TextPage>
  );
}

export function TermsPage({ site }: PageProps) {
  return (
    <TextPage title="Terms of use" intro={`Last updated: ${formatDate(site.termsUpdated)}`}>
      <p>
        These terms are for this website. By using it, you accept them. If you do not agree, please
        do not use the site.
      </p>

      <h2>What the site is for</h2>
      <p>
        The site describes Kloster AI Studio and publishes guides about working with AI on code. It
        is run by {operator(site)}. You may read it, link to it, and quote short parts with a link
        to the page.
      </p>

      <h2>Our text and pictures</h2>
      <p>
        The text, the pictures, and the name Kloster AI Studio belong to us, if nothing else is
        written next to them. Please ask before you copy whole pages. You may use the code examples
        in the guides freely.
      </p>

      <h2>The app</h2>
      <p>
        The app is a separate thing. Its source code can be read on GitHub. No license for reuse has
        been published for it so far, so ask us before you publish a changed version.
      </p>

      <h2>No guarantee</h2>
      <p>
        We write carefully, but software changes and we make mistakes. The guides are general
        information and not advice for your special case. Check a command before you run it, and
        keep a backup of important work. As far as the law allows, we are not liable for damage that
        comes from using this site. This does not limit rights that the law gives you and that
        cannot be taken away by contract.
      </p>

      <h2>Ads and links</h2>
      <p>
        Some pages show ads from Google. We do not choose each ad, and an ad is not a recommendation
        from us. We also link to other websites. Their owners are responsible for them.
      </p>

      <h2>Please do not</h2>
      <ul>
        <li>try to break into the site or overload it</li>
        <li>click on ads to earn money for us or ask others to do so</li>
        <li>copy the site to pretend that you are Kloster AI Studio</li>
      </ul>

      <h2>Changes and questions</h2>
      <p>
        We may change these terms. The date at the top shows the latest version. If you have a
        question, write to <Email site={site} />.
      </p>
    </TextPage>
  );
}

export function NotFoundPage() {
  return (
    <TextPage
      title="This page does not exist"
      intro="The address may be old or have a typing mistake."
    >
      <p>
        Go to the <a href="/">start page</a> or look through the <a href="/guides/">guides</a>.
      </p>
    </TextPage>
  );
}
