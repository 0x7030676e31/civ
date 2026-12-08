//! CiV. For now it shows the land and the interface over it: drag to look around, scroll to zoom.

// A game on Windows should not open a console beside its window.
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod app;
mod saves;
mod ui;
mod world_view;

fn main() -> eframe::Result {
    let options = eframe::NativeOptions {
        viewport: eframe::egui::ViewportBuilder::default()
            .with_title("CiV")
            .with_inner_size([1280.0, 720.0])
            // The narrowest the interface is laid out for.
            .with_min_inner_size([640.0, 440.0]),
        ..Default::default()
    };

    eframe::run_native(
        "CiV",
        options,
        Box::new(|context| Ok(Box::new(app::App::new(context, saves::Saves::usual())?))),
    )
}
