//! The checks CI runs.

use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

const STEPS: [&[&str]; 3] = [
    &["fmt", "--all", "--", "--check"],
    &["clippy", "--workspace", "--all-targets", "--", "-D", "warnings"],
    &["test", "--workspace"],
];

pub(crate) fn run() -> Result<(), String> {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");

    no_unstable_features(&root.join("crates"))?;

    for step in STEPS {
        println!("== cargo {}", step.join(" "));

        let status = Command::new("cargo")
            .args(step)
            .current_dir(&root)
            .status()
            .map_err(|error| format!("cargo did not start: {error}"))?;

        if !status.success() {
            return Err(format!("failed: cargo {}", step.join(" ")));
        }
    }

    println!("all checks passed");

    Ok(())
}

/// The toolchain is nightly only for rustfmt: the code itself must build on stable.
fn no_unstable_features(folder: &Path) -> Result<(), String> {
    let entries = fs::read_dir(folder).map_err(|error| format!("{}: {error}", folder.display()))?;

    for entry in entries.flatten() {
        let path = entry.path();

        if path.is_dir() {
            no_unstable_features(&path)?;
        } else if path.extension().is_some_and(|extension| extension == "rs") {
            let text = fs::read_to_string(&path).map_err(|error| format!("{}: {error}", path.display()))?;

            // Put together here so that this file does not find itself.
            if text
                .lines()
                .any(|line| line.trim_start().starts_with(concat!("#![", "feature")))
            {
                return Err(format!("{} turns on a nightly feature", path.display()));
            }
        }
    }

    Ok(())
}
