---
sidebar_position: 4
---

# Installation

Start with the task you want to do. If your project already provides a Synkronus server, use that server. If you are responsible for hosting a new project, follow the server installation guide.

## What to install

| Task | Start here | Access and options |
| --- | --- | --- |
| Collect data | [Install Formulus](/docs/getting-started/installation/installing-formulus) on your phone or tablet. | Use your project's server URL and login or onboarding QR code. Desktop and the CLI are optional. |
| Host a project | [Install Synkronus](/docs/getting-started/installation/installing-synkronus) to run your own server. | The CLI is optional for automation. |
| Manage data | [Install ODE Desktop](/docs/getting-started/installation/installing-ode-desktop) to import and work with local data. | Connect to your project's server to sync. Formulus and the CLI are optional. |
| Use a terminal | Get the Synkronus CLI from [Downloads](/downloads). See the [CLI reference](/docs/reference/synkronus-cli) for setup. | Sign in with your server URL and credentials. The CLI is optional for other workflows. |

Synkronus uses PostgreSQL to store data. The standard deployment includes the browser-based Portal. If your project already has a hosted server, administrators can sign in to its Portal with their project account.

## Included components and developer tools

Formplayer renders forms and comes with Formulus and ODE Desktop. There is no separate Formplayer installation for users of those apps.

If you are [building a custom app](/docs/guides/building-custom-apps), you can preview it locally in ODE Desktop and test it on a device in Formulus. If you are contributing to ODE itself, see the [developer installation guide](/docs/development/installation) for source builds.

## For IT / infrastructure teams

Hosting Synkronus for a study? See **[Server Architecture for IT](/docs/guides/server-architecture-for-it)** for a one-page overview: container layout, TLS, backups, and how custom apps (app bundles) relate to the server. For current releases and installation packages, see [Downloads](/downloads).
