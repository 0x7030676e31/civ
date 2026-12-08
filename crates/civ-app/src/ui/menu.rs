//! The menu, over everything else: the interface's size, the world being looked at, and the keys.

use civ_content::season::Season;
use eframe::egui::{self, Color32, RichText, Ui};

use super::{
    Request, State, World,
    theme::{self, AMBER},
    widgets,
};

const SCALES: [(f32, &str); 4] = [(0.9, "Small"), (1.0, "Normal"), (1.15, "Large"), (1.3, "Largest")];

const KEYS: [(&str, &str); 9] = [
    ("WASD, arrows, drag", "Move over the land"),
    ("Q, E, wheel", "Zoom"),
    ("B V I U C M", "Open a panel"),
    ("Space", "Pause and resume"),
    ("Tab", "Change speed"),
    ("T", "Clearing tool"),
    ("X", "Removal tool"),
    ("Right click", "Put the tool down"),
    ("Esc", "Put away the tool, then the panel"),
];

pub(crate) fn show(
    context: &egui::Context,
    state: &mut State,
    world: &mut World,
    requests: &mut Vec<Request>,
) {
    let screen = context.content_rect();
    let width = (screen.width() - 4.0 * theme::MARGIN).min(420.0);
    let height = screen.height() - 6.0 * theme::MARGIN;
    let modal = egui::Modal::new(egui::Id::unique("menu"))
        .frame(egui::Frame::new())
        .backdrop_color(Color32::from_black_alpha(150))
        .show(context, |ui| {
            widgets::panel(ui, |ui| {
                ui.set_width(width);
                egui::ScrollArea::vertical()
                    .max_height(height)
                    .auto_shrink([false, true])
                    .show(ui, |ui| contents(ui, state, world, requests));
            });
        });

    if modal.should_close() {
        state.panel = None;
    }
}

fn contents(ui: &mut Ui, state: &mut State, world: &mut World, requests: &mut Vec<Request>) {
    ui.horizontal(|ui| {
        ui.label(
            RichText::new("Menu")
                .font(theme::title(theme::TITLE))
                .color(AMBER),
        );
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            if widgets::button(ui, "Resume", false).clicked() {
                state.panel = None;
            }
        });
    });

    widgets::heading(ui, "Interface size");
    ui.horizontal_wrapped(|ui| {
        for (scale, name) in SCALES {
            if widgets::button(ui, name, (state.scale - scale).abs() < 0.01).clicked() {
                state.scale = scale;
            }
        }
    });

    ui.separator();
    widgets::heading(ui, "World");
    widgets::dim(ui, "For looking about while the game is being rebuilt.");
    ui.horizontal(|ui| {
        ui.label("Seed");

        let entry = ui.add(egui::TextEdit::singleline(&mut world.seed).desired_width(160.0));

        if entry.lost_focus() && ui.input(|input| input.key_pressed(egui::Key::Enter)) {
            requests.push(Request::NewSeed);
        }
    });
    ui.horizontal_wrapped(|ui| {
        for season in Season::ALL {
            if widgets::button(ui, season.name(), world.season == season).clicked() {
                world.season = season;
            }
        }
    });
    ui.checkbox(&mut world.plants, "Plants");
    ui.checkbox(&mut world.preview, "Redrawn buildings preview");

    ui.separator();
    widgets::heading(ui, "Keys");
    egui::Grid::new("keys").num_columns(2).show(ui, |ui| {
        for (keys, does) in KEYS {
            ui.label(RichText::new(keys).font(theme::bold(theme::SMALL)));
            ui.label(RichText::new(does).font(theme::body(theme::SMALL)));
            ui.end_row();
        }
    });

    ui.separator();

    if widgets::button(ui, "Quit the game", false).clicked() {
        requests.push(Request::Quit);
    }
}
