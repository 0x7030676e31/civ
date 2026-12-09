//! The menu, over everything else: the interface's size, founding a new camp, and the keys.

use eframe::egui::{self, Color32, RichText, Ui};

use super::{
    Request, State,
    theme::{self, AMBER},
    widgets,
};

const SCALES: [(f32, &str); 4] = [(0.9, "Small"), (1.0, "Normal"), (1.15, "Large"), (1.3, "Largest")];

const KEYS: [(&str, &str); 10] = [
    ("WASD, arrows, drag", "Move over the land"),
    ("Q, E, wheel", "Zoom"),
    ("B V I U C M", "Open a panel"),
    ("Space", "Pause and resume"),
    ("Tab", "Change speed"),
    ("R", "Turn what is being placed"),
    ("T", "Clearing tool"),
    ("X", "Removal tool"),
    ("Right click", "Put the tool down"),
    ("Esc", "Put away the tool, then the panel"),
];

/// The width of the menu and how tall it may be before it scrolls.
fn room(context: &egui::Context) -> (f32, f32) {
    let screen = context.content_rect();

    (
        (screen.width() - 4.0 * theme::MARGIN).min(420.0),
        screen.height() - 6.0 * theme::MARGIN,
    )
}

fn body(ui: &mut Ui, state: &mut State, seed: &mut String, requests: &mut Vec<Request>) {
    let (width, height) = room(ui.ctx());

    widgets::panel(ui, |ui| {
        ui.set_width(width);
        egui::ScrollArea::vertical()
            .max_height(height)
            .auto_shrink([false, true])
            .show(ui, |ui| contents(ui, state, seed, requests));
    });
}

pub(crate) fn show(
    context: &egui::Context,
    state: &mut State,
    seed: &mut String,
    requests: &mut Vec<Request>,
) {
    let modal = egui::Modal::new(egui::Id::unique("menu"))
        .frame(egui::Frame::new())
        .backdrop_color(Color32::from_black_alpha(150))
        .show(context, |ui| body(ui, state, seed, requests));

    if modal.should_close() {
        state.panel = None;
    }
}

/// The menu on its way out, `solid` of the way from gone: nothing on it can be touched any more.
pub(crate) fn leaving(context: &egui::Context, state: &mut State, seed: &mut String, solid: f32) {
    let dark = Color32::from_black_alpha((150.0 * solid) as u8);

    egui::Area::new(egui::Id::unique("menu leaving"))
        .order(egui::Order::Foreground)
        .anchor(egui::Align2::CENTER_CENTER, egui::Vec2::ZERO)
        .interactable(false)
        .show(context, |ui| {
            let screen = ui.ctx().content_rect();

            ui.painter()
                .clone()
                .with_clip_rect(screen)
                .rect_filled(screen, egui::CornerRadius::ZERO, dark);
            ui.multiply_opacity(solid);
            body(ui, state, seed, &mut Vec::new());
        });
}

fn contents(ui: &mut Ui, state: &mut State, seed: &mut String, requests: &mut Vec<Request>) {
    ui.horizontal(|ui| {
        ui.label(
            RichText::new("Menu")
                .font(theme::bold(theme::HEADLINE))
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
    widgets::heading(ui, "For trying the game");
    ui.horizontal(|ui| {
        let label = if state.cloud {
            "Hide the cloud"
        } else {
            "Show the cloud"
        };

        if widgets::button(ui, label, !state.cloud).clicked() {
            state.cloud = !state.cloud;
        }
    });

    ui.separator();
    widgets::heading(ui, "New camp");
    ui.horizontal(|ui| {
        ui.label("Seed");

        let entry = ui.add(egui::TextEdit::singleline(seed).desired_width(150.0));
        let entered = entry.lost_focus() && ui.input(|input| input.key_pressed(egui::Key::Enter));

        if widgets::button(ui, "Found", false).clicked() || entered {
            requests.push(Request::NewCamp);
        }
    });
    widgets::dim(
        ui,
        "The game saves itself. The camp you leave is set aside as save.left.json.",
    );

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
