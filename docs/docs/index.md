---
sidebar_position: 1
---

# Open Data Ensemble

:::tip Pronunciation
ODE is pronounced like "code", without the "C."
:::

Open Data Ensemble (ODE) is a comprehensive platform for mobile data collection and synchronization. Built for researchers, health professionals, implementers, and developers, ODE provides a robust solution for designing forms, managing data securely, and synchronizing seamlessly across devices, even in offline conditions.

:::info Get started with ODE

**ODE Desktop** supports data stewardship and app bundle development, while **Formulus** supports mobile data collection, including offline workflows. [Install ODE Desktop](/docs/getting-started/installation/installing-ode-desktop) or continue with [Formulus on Android](/docs/getting-started/installation). Visit the [Downloads page](https://docs.opendataensemble.org/downloads) for current builds.

The source code for ODE is publicly available on GitHub. We welcome anyone willing to help with testing, development, or getting involved in the project.

**Get involved:** Reach out to us at [hello@opendataensemble.org](mailto:hello@opendataensemble.org) - we'd love to hear from you!

**Source Code:** Our monorepo on GitHub contains the source code for all components. Visit our repository: [https://github.com/OpenDataEnsemble/ode](https://github.com/OpenDataEnsemble/ode)

:::

## The Problem ODE Solves

Traditional data collection tools often have limitations:

- **No offline support** - Without internet, collection stops
- **Complexity** - Building forms requires technical expertise  
- **Inflexibility** - Customization is difficult and expensive
- **Lock-in** - Data is trapped in proprietary systems
- **Cost** - Enterprise solutions are prohibitively expensive

## How ODE Works

Collect observations in **Formulus**, even while offline. When connectivity returns, synchronize them with **Synkronus**. Then use **ODE Desktop** or export the data for analysis in other tools.

```mermaid
flowchart TD
    collect["Collect · Formulus"] --> sync["Sync · Synkronus"]
    sync --> analyze["Analyze · ODE Desktop or other tools"]
```

New to these terms? See the [Key Concepts glossary](./getting-started/key-concepts.md#terminology).

## What is ODE?

ODE is a modern toolkit that simplifies mobile data collection through:

- **Simplicity & Efficiency**: Quickly create complex, validated forms using a powerful yet intuitive JSON-based approach
- **Advanced Offline Sync**: Reliable and conflict-resilient synchronization powered by WatermelonDB
- **Flexible & Extensible UI**: Customize form presentation and interaction effortlessly with JSON Forms, enabling rich, interactive user experiences
- **Cross-platform Support**: Applications run on Android, iOS, and web platforms

## Current Members of the Ensemble

Here's an overview of the current members of the ensemble:

<img src="/img/component_overview.png" alt="Component overview" width="100%" />

* [formulus](/reference/formulus): The Android and iOS app for data collection and form interaction.
* [ode-desktop](/reference/ode-desktop): The desktop app for data stewardship and app bundle development (v1.1.0+).
* [Formplayer](/reference/formplayer): The form-rendering component that displays JSON Forms and supports interactive data collection.
* [synkronus](/reference/synkronus-server): The robust server backend managing synchronization and data storage.
* [synkronus-cli](/reference/synkronus-cli): Command-line interface for convenient server management and administrative tasks.
* [Synkronus Portal](/reference/synkronus-portal): The browser-based administration interface for managing users, app bundles, and data exports.

## Key Components

ODE consists of these main components that work together:

| Component | Description | Technology |
|-----------|-------------|------------|
| **Formulus** | Mobile application for Android and iOS | React Native |
| **ODE Desktop** | Desktop app for data management and app workbench | Tauri (React + Rust) |
| **Formplayer** | Web-based form rendering engine | React |
| **Synkronus** | Backend server for data synchronization | Go |
| **Synkronus CLI** | Command-line utility for administration | Go |
| **Synkronus Portal** | Web admin for users, bundles, and export | React |

## Core Capabilities

### Form Design

Create sophisticated forms using JSON schema definitions. ODE supports various question types including text, numbers, dates, selections, multimedia capture, GPS coordinates, and custom renderers.

### Offline Functionality

Work seamlessly in areas with unreliable connectivity. Data is stored locally and synchronized when network connectivity is available.

### Data Synchronization

Reliable bidirectional synchronization ensures data consistency across devices and servers, with conflict resolution built into the protocol.

### Custom Applications

Build custom applications that integrate with the ODE platform, allowing for specialized workflows and user interfaces.

## Getting Started

New to ODE? Start with our [Getting Started guide](/docs/getting-started/why-ode) to understand the platform and begin your first project.

For developers looking to contribute or extend ODE, see the [Development section](/docs/development/setup) for architecture details and contribution guidelines.

## Documentation Structure

New here? Begin with **Start here**, which has a pathway for your role: [collecting data](./collector/collector-index.md), [running a project](./implementer/implementer-index.md) or [building and contributing](./developer/developer-index.md).

The rest follows the [Divio documentation system](https://docs.divio.com/documentation-system/):

- [**Tutorials**](/docs/tutorials): Guided lessons that take you to a working result
- [**How-to guides**](/docs/how-to): Steps for reaching a specific goal
- [**Reference**](./reference/index.md): Accurate technical details, such as APIs and configuration
- [**Explanation**](/docs/explanation): Background on how ODE works and why

You can also visit [**Community**](./community/index.md) for help, examples and ways to contribute.

## Next Steps

- Read [What is ODE?](/docs/getting-started/what-is-ode) for a detailed overview
- Follow the [Installation guide](/docs/getting-started/installation) to set up your environment
- Create your [first form](/docs/using/your-first-form) to see ODE in action
- Explore the [API Reference](/docs/reference/rest-api/overview) for technical details
