import type { SidebarsConfig } from "@docusaurus/plugin-content-docs";

/**
 * Sidebar for the Open Data Ensemble documentation.
 *
 * Organised by the Divio documentation system
 * (https://docs.divio.com/documentation-system/), which separates docs into
 * four kinds that each serve one purpose:
 *
 * - Tutorials (learning-oriented): guided lessons with a guaranteed result
 * - How-to guides (problem-oriented): steps to reach a specific goal
 * - Reference (information-oriented): accurate technical description
 * - Explanation (understanding-oriented): background and design choices
 *
 * "Start here" keeps the persona entry points (data collectors, implementers,
 * developers) as pathways that link into the four sections.
 *
 * Phase 1 of the restructure only regroups pages; doc ids and URLs are
 * unchanged, so existing links from the apps and the website keep working.
 */
const generatedIndex = (slug: string, description: string) => ({
  type: "generated-index" as const,
  slug,
  description,
});

const sidebars: SidebarsConfig = {
  docs: [
    {
      type: "category",
      label: "Start here",
      collapsed: false,
      items: [
        { type: "doc", id: "index", label: "Welcome to ODE" },
        "getting-started/what-is-ode",
        "getting-started/why-ode",
        "getting-started/faq",
        { type: "link", label: "Downloads", href: "/downloads" },
        {
          type: "category",
          label: "Pathways",
          items: [
            {
              type: "doc",
              id: "collector/collector-index",
              label: "I collect data",
            },
            {
              type: "doc",
              id: "implementer/implementer-index",
              label: "I run a project",
            },
            {
              type: "doc",
              id: "developer/developer-index",
              label: "I build or contribute",
            },
          ],
        },
      ],
    },

    {
      type: "category",
      label: "Tutorials",
      link: generatedIndex(
        "/tutorials",
        "Learning-oriented lessons. Follow one from start to finish and you will have something working at the end.",
      ),
      items: [
        "collector/collector-getting-started",
        "getting-started/synkronus-quickstart",
        "using/your-first-form",
        "development/quick-start",
        "guides/building-custom-apps-v1",
        "guides/building-custom-apps-v2",
      ],
    },

    {
      type: "category",
      label: "How-to guides",
      link: generatedIndex(
        "/how-to",
        "Problem-oriented guides. Each one shows the steps to reach a specific goal.",
      ),
      items: [
        {
          type: "category",
          label: "Install",
          link: { type: "doc", id: "getting-started/installation" },
          items: [
            "getting-started/installation/installing-formulus",
            "getting-started/installation/installing-synkronus",
            "getting-started/installation/installing-ode-desktop",
          ],
        },
        {
          type: "category",
          label: "Collect data",
          items: [
            "collector/everyday-tasks",
            "using/formulus-features",
            "using/working-offline",
            "using/synchronization",
            "using/troubleshooting",
          ],
        },
        {
          type: "category",
          label: "Design forms",
          items: [
            "guides/form-design",
            "guides/choice-lists",
            "guides/form-translations",
            "guides/custom-question-types",
            "guides/custom-extensions",
            "guides/observation-queries",
          ],
        },
        {
          type: "category",
          label: "Build custom apps",
          items: [
            "guides/quick-start-custom-app",
            "using/custom-applications",
            "guides/custom-applications",
            "guides/ode-desktop-developer-mode",
            "guides/ai-agents",
          ],
        },
        {
          type: "category",
          label: "Run a server",
          items: [
            "guides/deployment",
            "guides/monitor-and-troubleshoot-server",
            "guides/back-up-and-restore",
            "guides/upgrade-synkronus",
            "using/data-management",
          ],
        },
        {
          type: "category",
          label: "Use ODE Desktop",
          link: { type: "doc", id: "using/ode-desktop/index" },
          items: [
            "using/ode-desktop/profiles",
            "using/ode-desktop/observations",
            "using/ode-desktop/import",
            "using/ode-desktop/sync",
            "using/ode-desktop/about",
            "using/ode-desktop/workbench-bundles",
            "using/ode-desktop/workbench-form-preview",
            "using/ode-desktop/workbench-custom-app",
            "using/ode-desktop/developer-mode",
          ],
        },
        {
          type: "category",
          label: "Develop ODE",
          items: [
            "developer/developer-getting-started",
            "development/setup",
            "development/installation",
            "development/installing-formulus-dev",
            "development/building-testing",
            "development/testflight",
            "development/contributing",
            "development/extending",
            "development/formulus-development",
            "development/formplayer-development",
            "development/synkronus-development",
            "development/synkronus-portal-development",
            "development/ode-desktop-development",
          ],
        },
      ],
    },

    {
      type: "category",
      label: "Reference",
      link: { type: "doc", id: "reference/index" },
      items: [
        {
          type: "category",
          label: "Forms and apps",
          items: [
            "reference/form-specifications",
            "reference/formplayer-contract",
            "reference/app-bundle-format",
          ],
        },
        {
          type: "category",
          label: "API",
          items: [
            "reference/rest-api/overview",
            "reference/rest-api/authentication",
            "reference/rest-api/sync",
            "reference/rest-api/app-bundle",
            "reference/rest-api/attachments",
          ],
        },
        {
          type: "category",
          label: "Components",
          items: [
            "reference/components",
            "reference/formulus",
            "reference/formplayer",
            "reference/synkronus-server",
            "reference/synkronus-cli",
            "reference/synkronus-portal",
            "reference/ode-desktop",
            "guides/component-library",
          ],
        },
        {
          type: "category",
          label: "Configuration",
          items: [
            "reference/configuration/client",
            "reference/configuration/server",
            "reference/security",
          ],
        },
      ],
    },

    {
      type: "category",
      label: "Explanation",
      link: generatedIndex(
        "/explanation",
        "Understanding-oriented background: how ODE works and why it is designed this way.",
      ),
      items: [
        "getting-started/key-concepts",
        "getting-started/architecture-overview",
        "explanation/how-sync-works",
        "explanation/how-forms-work",
        "guides/building-custom-apps",
        "using/app-bundles",
        "development/observation-journey",
        "implementer/implementer-overview",
        "guides/server-architecture-for-it",
        "development/architecture",
      ],
    },

    {
      type: "category",
      label: "Community",
      link: { type: "doc", id: "community/index" },
      items: [
        "community/getting-help",
        "community/examples",
        "community/contribute/about",
        "community/contribute/first-time",
        "community/contribute/code-of-conduct",
        {
          type: "category",
          label: "Governance",
          link: { type: "doc", id: "community/governance/index" },
          items: ["community/governance/join-a-council"],
        },
      ],
    },
  ],
};

export default sidebars;
