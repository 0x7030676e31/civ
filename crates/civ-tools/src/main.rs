//! Development commands.
//!
//! - `cargo run -p civ-tools -- check` formats, lints and tests: what must pass before a commit.
//! - `cargo run -p civ-tools -- shot <out.png> [seed] [tile_x] [tile_y] [zoom] [season]` draws the land
//!   without a window.

// This is a command line program: printing is how it speaks.
#![allow(clippy::print_stdout, clippy::print_stderr)]

mod check;
mod shot;

use std::process::ExitCode;

fn main() -> ExitCode {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let outcome = match arguments.split_first() {
        Some((command, [])) if command == "check" => check::run(),
        Some((command, rest)) if command == "shot" => shot::run(rest),
        _ => {
            Err("usage: civ-tools check | shot <out.png> [seed] [tile_x] [tile_y] [zoom] [season]".to_owned())
        }
    };

    match outcome {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("{message}");

            ExitCode::FAILURE
        }
    }
}
