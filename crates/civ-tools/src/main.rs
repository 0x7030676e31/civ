//! Development commands.
//!
//! - `cargo run -p civ-tools -- check` formats, lints and tests: what must pass before a commit.
//! - `cargo run -p civ-tools -- shot <out.png> [seed] [tile_x] [tile_y] [zoom] [season]` draws the land
//!   without a window.
//! - `cargo run -p civ-tools -- camp <out.png> [seed] [zoom] [season] [seconds]` draws the camp a seed
//!   founds, after that much play.
//! - `cargo run -p civ-tools -- art` repaints the building sprites.

// This is a command line program: printing is how it speaks.
#![allow(clippy::print_stdout, clippy::print_stderr)]

mod art;
mod check;
mod picture;
mod shot;

use std::process::ExitCode;

fn main() -> ExitCode {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let outcome = match arguments.split_first() {
        Some((command, [])) if command == "check" => check::run(),
        Some((command, [])) if command == "art" => art::run(),
        Some((command, rest)) if command == "shot" => shot::run(rest),
        Some((command, rest)) if command == "camp" => shot::camp(rest),
        _ => Err(
            "usage: civ-tools check | art | camp <out.png> [seed] [zoom] [season] [seconds] | \
                  shot <out.png> [seed] [tile_x] [tile_y] [zoom] [season]"
                .to_owned(),
        ),
    };

    match outcome {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("{message}");

            ExitCode::FAILURE
        }
    }
}
