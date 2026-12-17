/**
 * Redirects for documentation pages that were merged or removed.
 *
 * Old URLs are linked from the Formulus app, ODE Desktop, the website and
 * outside sites, so every removed page keeps working by sending readers to
 * the page that now holds its content.
 */
export type Redirect = {from: string; to: string};

const redirects: Redirect[] = [];

export default redirects;
