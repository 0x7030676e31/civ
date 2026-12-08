//! CiV, the game.

// A game on Windows should not open a console beside its window.
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod app;
mod report;
mod saves;
mod ui;
mod world_view;

use std::process::ExitCode;

use eframe::{egui, egui_wgpu::WgpuSetup};

fn main() -> ExitCode {
    let saves = saves::Saves::usual();
    let folder = saves
        .as_ref()
        .map_or_else(std::env::temp_dir, |saves| saves.folder().to_owned());
    let report = report::Report::begin(&folder);

    report.watch();

    let mut options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("CiV")
            .with_inner_size([1280.0, 720.0])
            // The narrowest the interface is laid out for.
            .with_min_inner_size([640.0, 440.0]),
        ..Default::default()
    };

    if let Some(backends) = report.backends()
        && let WgpuSetup::CreateNew(setup) = &mut options.wgpu_options.wgpu_setup
    {
        setup.instance_descriptor.backends = backends;
    }

    let told = report.clone();
    let ran = eframe::run_native(
        "CiV",
        options,
        Box::new(move |context| {
            let mut game = app::App::new(context, saves)?;

            game.report_to(told, context);

            Ok(Box::new(game))
        }),
    );

    match ran {
        Ok(()) => {
            report.note("Closed");

            ExitCode::SUCCESS
        }
        Err(error) => {
            report.fail(&format!("Could not run: {error}"));

            ExitCode::FAILURE
        }
    }
}
