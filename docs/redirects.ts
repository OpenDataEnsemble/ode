/**
 * Redirects for documentation pages that were merged or removed.
 *
 * Old URLs are linked from the Formulus app, ODE Desktop, the website and
 * outside sites, so every removed page keeps working by sending readers to
 * the page that now holds its content.
 */
export type Redirect = { from: string; to: string };

const redirects: Redirect[] = [
  {
    from: "/docs/community/support/getting-help",
    to: "/docs/community/getting-help",
  },
  {
    from: "/docs/community/support/reporting-issues",
    to: "/docs/community/getting-help",
  },
  {
    from: "/docs/community/resources/examples",
    to: "/docs/community/examples",
  },
  {
    from: "/docs/community/resources/projects",
    to: "/docs/community/examples",
  },
  {
    from: "/docs/guides/dynamic-choice-lists",
    to: "/docs/guides/choice-lists",
  },
  { from: "/docs/reference/api", to: "/docs/reference/rest-api/overview" },
  {
    from: "/docs/guides/configuration",
    to: "/docs/reference/configuration/server",
  },
  { from: "/docs/downloads", to: "/downloads" },
];

export default redirects;
