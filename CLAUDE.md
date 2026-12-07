# CiV

This branch rewrites the game in Rust (`crates/`). The web game (`src/`, TypeScript) is the reference until the
rewrite replaces it: do not change its behaviour here.

- Start with [docs/rewrite/PROGRESS.md](docs/rewrite/PROGRESS.md): what is done, what is next, open questions.
- Before changing a feature, read its card in [docs/rewrite/03-dependencies.md](docs/rewrite/03-dependencies.md).
- Code style and what to ask the owner first: [docs/rewrite/07-working-rules.md](docs/rewrite/07-working-rules.md).
- Before every commit: `cargo run -p civ-tools -- check`.
- The repository is public: no real names, email addresses or local file paths.
