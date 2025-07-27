# Contributing to Bakery CRM/ERP System

Thank you for your interest in contributing to the Bakery CRM/ERP System! This document provides guidelines and information for contributors.

## 🤝 How to Contribute

### Reporting Issues

1. **Search existing issues** first to avoid duplicates
2. **Use the issue template** when creating new issues
3. **Provide detailed information** including:
   - Steps to reproduce
   - Expected vs actual behavior
   - Environment details (OS, Node version, etc.)
   - Screenshots or error logs if applicable

### Submitting Changes

1. **Fork the repository**
2. **Create a feature branch** from `main`
   ```bash
   git checkout -b feature/your-feature-name
   ```
3. **Make your changes** following our coding standards
4. **Write or update tests** for your changes
5. **Run the test suite** to ensure everything passes
6. **Commit your changes** with clear, descriptive messages
7. **Push to your fork** and submit a pull request

## 📋 Development Guidelines

### Code Style

#### TypeScript/JavaScript
- Use TypeScript strict mode
- Follow ESLint configuration
- Use Prettier for code formatting
- Prefer `const` over `let`, avoid `var`
- Use meaningful variable and function names
- Add JSDoc comments for public APIs

#### Python
- Follow PEP 8 style guide
- Use type hints where appropriate
- Write docstrings for functions and classes
- Use meaningful variable names

### Testing Requirements

All contributions must include appropriate tests:

#### Backend (Node.js)
- **Unit tests** for business logic
- **Integration tests** for API endpoints
- **Security tests** for authentication/authorization
- **Performance tests** for critical paths

#### Frontend (React)
- **Component tests** using React Testing Library
- **Accessibility tests** using jest-axe
- **Integration tests** for user workflows

#### AI Service (Python)
- **Unit tests** using pytest
- **Integration tests** for API endpoints
- **Model validation tests** for ML components

### Security Guidelines

- **Never commit sensitive data** (passwords, API keys, etc.)
- **Validate all inputs** on both client and server
- **Use parameterized queries** to prevent SQL injection
- **Implement proper authentication** and authorization
- **Follow OWASP security guidelines**
- **Run security tests** before submitting

### Accessibility Requirements

- **Follow WCAG 2.1 AA guidelines**
- **Test with screen readers**
- **Ensure keyboard navigation** works properly
- **Maintain proper color contrast**
- **Add appropriate ARIA labels**

## 🏗️ Development Setup

### Prerequisites
- Node.js 18+
- PostgreSQL 13+
- Python 3.9+
- Git

### Setup Steps
1. Clone your fork
2. Install dependencies: `npm run install:all`
3. Set up environment files
4. Run database migrations
5. Start development servers: `npm run dev`

### Running Tests
```bash
# All tests
npm run test

# Specific test suites
npm run test:backend
npm run test:frontend
npm run test:ai

# Comprehensive testing
npm run test:comprehensive
```

## 📝 Commit Message Guidelines

Use clear, descriptive commit messages:

### Format
```
type(scope): brief description

Detailed explanation if needed

Fixes #issue-number
```

### Types
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting, etc.)
- `refactor`: Code refactoring
- `test`: Adding or updating tests
- `chore`: Maintenance tasks

### Examples
```
feat(auth): add two-factor authentication support

Implements TOTP-based 2FA for enhanced security.
Includes user settings UI and backup codes.

Fixes #123
```

```
fix(inventory): resolve stock calculation error

Fixed issue where negative stock values were
allowed in certain edge cases.

Fixes #456
```

## 🔍 Code Review Process

### For Contributors
- Ensure your PR has a clear description
- Link to relevant issues
- Include screenshots for UI changes
- Respond promptly to review feedback
- Keep PRs focused and reasonably sized

### Review Criteria
- **Functionality**: Does it work as intended?
- **Code Quality**: Is it readable and maintainable?
- **Testing**: Are there adequate tests?
- **Security**: Are there any security concerns?
- **Performance**: Does it impact performance?
- **Accessibility**: Does it maintain accessibility standards?

## 🚀 Release Process

### Versioning
We follow [Semantic Versioning](https://semver.org/):
- **MAJOR**: Breaking changes
- **MINOR**: New features (backward compatible)
- **PATCH**: Bug fixes (backward compatible)

### Release Steps
1. Update version numbers
2. Update CHANGELOG.md
3. Create release branch
4. Run full test suite
5. Create GitHub release
6. Deploy to staging
7. Deploy to production

## 📚 Documentation

### Required Documentation
- **Code comments** for complex logic
- **API documentation** for new endpoints
- **README updates** for new features
- **Migration guides** for breaking changes

### Documentation Style
- Use clear, concise language
- Include code examples
- Add screenshots for UI features
- Keep documentation up to date

## 🐛 Bug Reports

### Before Reporting
1. Check if it's already reported
2. Try to reproduce consistently
3. Test on latest version

### Bug Report Template
```markdown
**Describe the bug**
A clear description of what the bug is.

**To Reproduce**
Steps to reproduce the behavior:
1. Go to '...'
2. Click on '....'
3. See error

**Expected behavior**
What you expected to happen.

**Screenshots**
If applicable, add screenshots.

**Environment:**
- OS: [e.g. macOS, Windows, Linux]
- Browser: [e.g. Chrome, Firefox, Safari]
- Node.js version: [e.g. 18.17.0]
- Database version: [e.g. PostgreSQL 13.11]

**Additional context**
Any other context about the problem.
```

## 💡 Feature Requests

### Before Requesting
1. Check existing feature requests
2. Consider if it fits the project scope
3. Think about implementation complexity

### Feature Request Template
```markdown
**Is your feature request related to a problem?**
A clear description of what the problem is.

**Describe the solution you'd like**
A clear description of what you want to happen.

**Describe alternatives you've considered**
Other solutions you've considered.

**Additional context**
Any other context or screenshots.
```

## 🏷️ Labels

We use labels to categorize issues and PRs:

### Type Labels
- `bug`: Something isn't working
- `enhancement`: New feature or request
- `documentation`: Documentation improvements
- `security`: Security-related issues

### Priority Labels
- `priority: high`: Critical issues
- `priority: medium`: Important issues
- `priority: low`: Nice to have

### Status Labels
- `status: needs review`: Awaiting review
- `status: in progress`: Being worked on
- `status: blocked`: Blocked by dependencies

## 🎯 Areas for Contribution

### High Priority
- Security improvements
- Performance optimizations
- Accessibility enhancements
- Test coverage improvements

### Medium Priority
- New features
- UI/UX improvements
- Documentation updates
- Bug fixes

### Good First Issues
Look for issues labeled `good first issue` - these are perfect for new contributors!

## 📞 Getting Help

- **GitHub Issues**: For bugs and feature requests
- **GitHub Discussions**: For questions and general discussion
- **Documentation**: Check existing docs first
- **Code Comments**: Look for inline documentation

## 🙏 Recognition

Contributors will be recognized in:
- CONTRIBUTORS.md file
- Release notes
- GitHub contributors section

Thank you for contributing to the Bakery CRM/ERP System! 🥖