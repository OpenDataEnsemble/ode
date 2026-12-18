import Head from '@docusaurus/Head';
import {Redirect, useLocation} from '@docusaurus/router';

export default function Home() {
  const {search, hash} = useLocation();
  const destination = `/docs/${search}${hash}`;

  return (
    <>
      {/* GitHub Pages serves static HTML before the client router starts. */}
      <Head>
        <title>ODE documentation</title>
        <meta httpEquiv="refresh" content={`0;url=${destination}`} />
      </Head>
      <Redirect to={destination} />
    </>
  );
}
