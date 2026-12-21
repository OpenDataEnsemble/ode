---
sidebar_position: 3
---

# Contributing

Guide to contributing to ODE, including contribution process, coding standards, and community guidelines.

## Overview

ODE is an open-source project and welcomes contributions from the community. We believe that diverse perspectives and varied skill sets make our project stronger.

## Documentation URL convention

- **`/docs/developer/*`** — Persona landing pages (overview, getting started paths)
- **`/docs/development/*`** — Substantive developer content (architecture, setup, component guides)

When adding links in docs, use the full path prefix `/docs/...`.

## Ways to Contribute

You can contribute to ODE in many ways:

- **Code Contributions**: Bug fixes, new features, improvements
- **Documentation**: Improve existing docs, add examples, fix typos
- **Testing**: Test the platform, report bugs, verify fixes
- **Community**: Help others, answer questions, share use cases
- **Design**: UI/UX improvements, design system contributions
- **Translation**: Help translate documentation and interfaces

## Your first documentation contribution {#documentation}

You do not need to build Formulus, Formplayer, ODE Desktop, or
Synkronus to fix a typo or improve an existing documentation page.
For documentation-only changes, you only need Git and the
documentation site's Node.js and pnpm toolchain.

This walkthrough uses a small wording improvement on the
Contributing page as an example.

### 1. Find the Markdown source

Open the published page and select **Edit this page** at the
bottom. This takes you to the corresponding source file on
GitHub's `dev` branch.

For example:

- Published page: [Contributing](/docs/development/contributing)
- Repository source: [`docs/docs/development/contributing.md`](https://github.com/OpenDataEnsemble/ode/blob/dev/docs/docs/development/contributing.md)

The first `docs/` directory contains the documentation site.
The second `docs/` directory contains its Markdown and MDX
content. For this page, `development/contributing.md`
corresponds to the published URL `/docs/development/contributing`.

### 2. Fork the repository and create a branch

[Fork the ODE repository](https://github.com/OpenDataEnsemble/ode/fork)
on GitHub. Replace `YOUR_USERNAME` with your GitHub username
in the commands below.

From the directory where you keep your projects, run:

```bash
git clone https://github.com/YOUR_USERNAME/ode.git
cd ode
git remote add upstream https://github.com/OpenDataEnsemble/ode.git
git fetch upstream
git switch -c docs/contributing-wording upstream/dev
```

If you already have a local clone with the `upstream` remote
configured, start from its repository root and run only the
last two commands. Make sure your working tree is clean first.

### 3. Make a small documentation edit

From the repository root, open
`docs/docs/development/contributing.md` in your text editor.

For this practice example, find the heading
`### 1. Find Something to Work On` in the general contribution
process and change it to `### 1. Find an Issue to Work On`.

Save the file and inspect the change from the repository root:

```bash
git diff -- docs/docs/development/contributing.md
```

The diff should contain only the intended wording change.
For a real contribution, choose an improvement that is still
needed and keep unrelated changes out of the same pull request.

### 4. Preview the documentation locally

Follow the [documentation setup instructions](https://github.com/OpenDataEnsemble/ode/blob/dev/docs/README.md)
for installation details.

From the repository root, enter the documentation directory,
install its dependencies, and start the development server:

```bash
cd docs
pnpm install
pnpm start
```

Open the local address printed in the terminal and navigate to
`/docs/development/contributing`. Confirm that the updated
heading appears and the page renders correctly.

The development server reloads when you save documentation
changes. Stop it with `Ctrl+C` when you finish reviewing.

### 5. Validate the change

From the `docs/` directory, run:

```bash
pnpm run validate
```

This runs the documentation tests and builds the site, checking
internal links and configuration as well as page compilation.
Resolve any errors before submitting your contribution.

Return to the repository root and review your changes:

```bash
cd ..
git diff --check
git status --short
git diff -- docs/docs/development/contributing.md
```

No mobile, desktop, or backend build is required for this
documentation-only example.

If you are following this walkthrough only for practice, stop
here without committing or pushing the sample edit.

### 6. Commit and open a pull request

For a real documentation contribution, stage only the file
you intended to change. From the repository root, run:

```bash
git add docs/docs/development/contributing.md
git commit -m "docs(contributing): clarify issue selection heading"
git push -u origin docs/contributing-wording
```

Open a pull request on GitHub using:

- Base repository: `OpenDataEnsemble/ode`
- Base branch: `dev`
- Head repository: your fork
- Compare branch: `docs/contributing-wording`

Use a descriptive Conventional Commit title and complete the
[pull request template](https://github.com/OpenDataEnsemble/ode/blob/dev/.github/pull_request_template.md).
Explain what changed, why it helps, and which validation checks
passed. Link the relevant issue when applicable.

Read the [repository contribution guidelines](https://github.com/OpenDataEnsemble/ode/blob/dev/CONTRIBUTING.md)
for the full contribution and review process.

After submitting the pull request, monitor its CI checks and
respond to maintainer feedback.

## Contribution Process

### 1. Find Something to Work On

- Browse [GitHub Issues](https://github.com/OpenDataEnsemble/ode/issues) for open issues
- Look for issues labeled `good first issue` for beginners
- Check discussions for ideas and feature requests
- Review documentation for gaps or improvements

### 2. Set Up Development Environment

Follow the [Development Setup guide](/development/setup) to set up your local environment.

### 3. Create a Branch

```bash
git checkout -b feature/your-feature-name
# or
git checkout -b fix/your-bug-fix
```

Use descriptive branch names:
- `feature/` for new features
- `fix/` for bug fixes
- `docs/` for documentation
- `refactor/` for code refactoring

### 4. Make Your Changes

- Write clean, well-documented code
- Follow coding standards (see below)
- Add tests for new functionality
- Update documentation as needed

### 5. Test Your Changes

```bash
# Frontend projects (from each package directory; see Development Setup for pnpm)
cd formulus && pnpm run lint && pnpm run format:check && pnpm run test --ci --coverage --watchAll=false
cd formulus-formplayer && pnpm run lint && pnpm run format:check && pnpm run test run

# Go projects
cd synkronus && go test ./...
go fmt ./...
```

### 6. Commit Your Changes

Write clear, descriptive commit messages:

```
feat: Add support for custom question types

- Add interface for custom renderers
- Implement renderer registration
- Add documentation and examples
```

**Commit Message Format:**
- `feat:` for new features
- `fix:` for bug fixes
- `docs:` for documentation
- `style:` for formatting
- `refactor:` for code refactoring
- `test:` for tests
- `chore:` for maintenance

### 7. Push and Create Pull Request

```bash
git push origin feature/your-feature-name
```

Create a pull request on GitHub with:

- Clear description of changes
- Reference to related issues
- Screenshots (if UI changes)
- Testing notes

## Coding Standards

### Frontend (React/React Native)

**TypeScript:**
- Use TypeScript for all new code
- Enable strict type checking
- Define interfaces for data structures
- Avoid `any` type

**Code Style:**
- Follow ESLint rules
- Use Prettier for formatting
- Use functional components with hooks
- Keep components small and focused

**Example:**

```typescript
interface User {
  id: string;
  username: string;
  role: 'read-only' | 'read-write' | 'admin';
}

const UserProfile: React.FC<{user: User}> = ({user}) => {
  return <div>{user.username}</div>;
};
```

### Backend (Go)

**Code Style:**
- Follow `gofmt` formatting
- Use `golint` recommendations
- Write clear, descriptive function names
- Add godoc comments for exported functions

**Example:**

```go
// GetUser retrieves a user by username.
// Returns an error if the user is not found.
func (s *Service) GetUser(username string) (*User, error) {
    // Implementation
}
```

**Error Handling:**
- Always handle errors explicitly
- Return descriptive error messages
- Use error wrapping for context

### General Guidelines

- **Write clear code**: Code should be self-documenting
- **Add comments**: Explain why, not what
- **Keep functions small**: Single responsibility principle
- **Use meaningful names**: Variables and functions should be descriptive
- **Avoid duplication**: DRY (Don't Repeat Yourself)
- **Test your code**: Write tests for new functionality

## Code Quality Checks

### Before Submitting

Ensure your code passes all quality checks:

```bash
# Frontend (pnpm, per package directory)
pnpm run lint
pnpm run format:check
pnpm run test

# Backend
go test ./...
go fmt ./...
go vet ./...
```

### CI/CD Checks

The CI pipeline automatically checks:

- Linting (ESLint for frontend)
- Formatting (Prettier for frontend, gofmt for backend)
- Tests (Jest for frontend, go test for backend)
- Build (ensures code compiles)

## Pull Request Guidelines

### PR Description

Include:

- **Summary**: Brief description of changes
- **Motivation**: Why this change is needed
- **Changes**: What was changed
- **Testing**: How it was tested
- **Screenshots**: If UI changes
- **Related Issues**: Link to related issues

### Review Process

- Maintainers will review your PR
- Address feedback promptly
- Be open to suggestions
- Keep discussions constructive

### After Approval

- Maintainers will merge your PR
- Your contribution will be included in the next release
- Thank you for contributing!

## Code of Conduct

We are committed to providing a welcoming and inclusive environment. Please:

- Be respectful and considerate
- Welcome newcomers and help them learn
- Focus on constructive feedback
- Respect different viewpoints and experiences

## Getting Help

If you need help:

- Check the [documentation](/)
- Search [GitHub Issues](https://github.com/OpenDataEnsemble/ode/issues)
- Ask in [GitHub Discussions](https://github.com/OpenDataEnsemble/ode/discussions)
- Contact maintainers

## Recognition

Contributors are recognized in:

- GitHub contributors list
- Release notes
- Project documentation

Thank you for contributing to ODE!

## Related Documentation

- [Development Setup](/development/setup)
- [Building & Testing](/development/building-testing)
- [Architecture Overview](/development/architecture)
