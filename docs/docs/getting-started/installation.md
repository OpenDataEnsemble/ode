---
sidebar_position: 4
---

# Installation

Start with the task you want to do. If your project already provides a Synkronus server, use that server. If you are responsible for hosting a new project, follow the server installation guide.

## What to install

| Your task | Start here | What else you need |
| --- | --- | --- |
| Collect observations | [Install Formulus](/docs/getting-started/installation/installing-formulus) on your phone or tablet. | Use the server URL and credentials or onboarding QR code from your project. Desktop and the CLI are optional. |
| Host a project | [Install Synkronus](/docs/getting-started/installation/installing-synkronus) if your team needs to run its own server. | Synkronus uses PostgreSQL to store data. The CLI is optional for automation. |
| Manage data on a computer | [Install ODE Desktop](/docs/getting-started/installation/installing-ode-desktop) to import and work with local observations. | To sync, connect to your project's Synkronus server. Formulus and the CLI are optional. |
| Work from a terminal or automate tasks | Get the Synkronus CLI from [Downloads](/downloads). Use the [CLI reference](/docs/reference/synkronus-cli) for setup. | For tasks that require sign-in, use your server URL and credentials. The CLI is optional for mobile, desktop, and browser workflows. |

If your project already has a hosted server, administrators can sign in to its Portal with their project account. The standard Synkronus deployment includes the Portal, which you open in a browser.

## Included components and developer tools

Formplayer renders forms and comes with Formulus and ODE Desktop. There is no separate Formplayer installation for users of those apps.

If you are [building a custom app](/docs/guides/building-custom-apps), use ODE Desktop to preview it locally and Formulus to test it on a device. If you are contributing to ODE itself, see the [developer installation guide](/docs/development/installation) for source builds.

## For IT / infrastructure teams

Hosting Synkronus for a study? See **[Server Architecture for IT](/docs/guides/server-architecture-for-it)** for a one-page overview: container layout, TLS, backups, and how custom apps (app bundles) relate to the server. Current platform release: **v1.3.2**.
