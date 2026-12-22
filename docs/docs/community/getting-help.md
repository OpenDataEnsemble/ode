---
sidebar_position: 1
---

# Getting Help

Resources and channels for getting help with ODE.

## Support Channels

### Documentation

The first place to look for help is this documentation site. It covers:

- Installation and setup guides
- Usage instructions
- API reference
- Troubleshooting guides
- FAQ section

### Community Forum

Visit the [ODE forum](https://forum.opendataensemble.org/) to ask questions, share knowledge, and learn from other community members.

For example, ask how to prepare Formulus for offline data collection before a field visit.

### GitHub

- **Issues**: Report reproducible bugs or request features on [GitHub Issues](https://github.com/OpenDataEnsemble/ode/issues)
- **Discussions**: Join project discussions on [GitHub Discussions](https://github.com/OpenDataEnsemble/ode/discussions)
- **Repository**: Browse the source code at [GitHub Repository](https://github.com/OpenDataEnsemble/ode)

For example, if Formulus consistently closes when opening a particular form, report the bug on GitHub with the steps to reproduce it, the expected behavior, and your app version.

### Email

For private inquiries, general inquiries, or to get involved, contact the team directly:

- **Email**: [hello@opendataensemble.org](mailto:hello@opendataensemble.org)

## Before Asking for Help

To get the most effective help, please:

1. **Search existing resources**: Check the documentation, FAQ, community forum, and existing GitHub issues
2. **Provide context**: Include relevant information about your setup, error messages, and what you've tried
3. **Be specific**: Describe the problem clearly and include steps to reproduce if applicable

## Common Issues

Many common issues are covered in the [Troubleshooting guide](/using/troubleshooting). Check there first for:

- Connection issues
- Synchronization problems
- Form-related errors
- Data management issues
- Performance problems

## Reporting Issues

When reporting issues on GitHub, please include:

- **Description**: Clear description of the problem
- **Steps to reproduce**: If applicable, steps to reproduce the issue
- **Expected behavior**: What you expected to happen
- **Actual behavior**: What actually happened
- **Environment**: Operating system, ODE version, component versions
- **Error messages**: Any error messages or logs
- **Screenshots**: If applicable, screenshots showing the issue

### Before you share screenshots or logs

Screenshots and logs can contain more than the error. Before sharing anything on the public forum or in a GitHub issue, check it for and redact:

- Passwords and tokens (including `Authorization` headers)
- QR codes
- Names, email addresses and other identifying details of people in the data
- Household or observation locations and other identifying observation data

For example (fictional), this log line contains details that should not be posted:

```
2026-01-01T09:00:00Z ODE 1.0.0 ERROR sync pull failed: POST /api/sync/pull 401 for user "jane.doe@example.com" household at (-1.2345, 36.7890) Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJqYW5lLTk5OTkifQ
```

Redacted, it keeps everything needed to diagnose the problem:

```
2026-01-01T09:00:00Z ODE 1.0.0 ERROR sync pull failed: POST /api/sync/pull 401 for user [redacted] household at [redacted] Authorization: Bearer [redacted]
```

If what you found involves credentials, tokens, identifiable observation data, or a security vulnerability, do not post it on the public forum or in a GitHub issue. Use the private channel on the [Contact page](https://opendataensemble.org/contact/) instead.

See [Reporting Issues on GitHub](https://github.com/OpenDataEnsemble/ode/issues/new) to create a new issue.

## Contributing

If you'd like to contribute to ODE, see the [Contributing guide](/development/contributing) for information on how to get started.

## Related Resources

- [FAQ](/getting-started/faq)
- [Troubleshooting Guide](/using/troubleshooting)
- [GitHub Issues](https://github.com/OpenDataEnsemble/ode/issues)
- [Examples](/community/examples)
