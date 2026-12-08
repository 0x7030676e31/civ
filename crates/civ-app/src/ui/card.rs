//! The card at the right side about whatever has been clicked. From the top: its picture with name and state,
//! the way to close it in the corner, what it is, anything wrong, what is under way, the facts in short
//! sections, and what can be done along the foot.

use civ_content::job::Job;
use civ_sim::Dealing;
use eframe::egui::{self, Align, Align2, Layout, RichText, TextureHandle, Ui, vec2};

use super::{
    Facts, Panel, Request, State,
    inspect::{Card, Deeds, Meter, Picture, Section, Tone},
    model::Broken,
    theme::{self, AMBER, BEVEL, BONE, DIM, EMBER, INK, MEADOW, SAND},
    widgets,
};

/// How wide the card is, in points.
pub(crate) const WIDTH: f32 = 332.0;
/// The frame about the picture, and the way to close beside the name.
const FRAME: egui::Vec2 = vec2(92.0, 92.0);
const CLOSE: egui::Vec2 = vec2(22.0, 22.0);
/// Where values start, so that they stand in a column.
const NAMES: f32 = 84.0;
/// Pictures of things that move go through their frames this fast, a second.
const FRAMES_A_SECOND: f64 = 7.0;

fn colour(tone: Tone) -> egui::Color32 {
    match tone {
        Tone::Plain => SAND,
        Tone::Good => MEADOW,
        Tone::Bad => EMBER,
    }
}

/// The framed picture, with the name, the sort of thing and its state beside it, and the cross in the corner.
fn head(ui: &mut Ui, state: &mut State, picture: &TextureHandle, card: &Card) {
    ui.horizontal_top(|ui| {
        let shown = widgets::enlarged(ui, picture, FRAME - vec2(8.0, 8.0));
        let (frame, _) = ui.allocate_exact_size(FRAME, egui::Sense::hover());

        ui.painter()
            .extend(widgets::bevel(frame.shrink(theme::LINE), BEVEL, INK, INK));
        widgets::draw(
            ui.painter(),
            picture,
            egui::Rect::from_center_size(frame.center(), shown),
            egui::Color32::WHITE,
        );
        ui.add_space(theme::GAP);
        ui.vertical(|ui| {
            ui.spacing_mut().item_spacing.y = 2.0;
            ui.with_layout(Layout::right_to_left(Align::Min), |ui| {
                let cross = widgets::press(ui, CLOSE, false, |painter, rect, colour| {
                    painter.text(
                        rect.center(),
                        Align2::CENTER_CENTER,
                        "×",
                        theme::bold(theme::LARGE),
                        colour,
                    );
                });
                let cross = widgets::named(cross, "Close");

                if widgets::tip(cross, "Close", &["Esc"]).clicked() {
                    state.look = None;
                }

                ui.with_layout(Layout::left_to_right(Align::Min), |ui| {
                    let name = RichText::new(card.name)
                        .font(theme::bold(theme::LARGE))
                        .color(AMBER);

                    ui.add(egui::Label::new(name).wrap());
                });
            });
            widgets::dim(ui, &card.sort);
            ui.add_space(theme::GAP);

            let (word, tone) = card.state;

            ui.label(
                RichText::new(word)
                    .font(theme::bold(theme::BODY))
                    .color(colour(tone)),
            );
        });
    });
}

fn meter(ui: &mut Ui, meter: &Meter) {
    ui.add_space(2.0);
    ui.label(RichText::new(&meter.label).font(theme::body(theme::SMALL)));
    widgets::meter(
        ui,
        ui.available_width() - 4.0,
        meter.at as f32,
        colour(meter.tone),
    );
}

fn section(ui: &mut Ui, section: &Section) {
    ui.add_space(theme::GAP);
    ui.label(
        RichText::new(section.title)
            .font(theme::bold(theme::SMALL))
            .color(SAND),
    );
    ui.scope(|ui| {
        ui.spacing_mut().item_spacing.y = 1.0;

        for (name, value) in &section.rows {
            ui.horizontal_top(|ui| {
                let (room, _) = ui.allocate_exact_size(vec2(NAMES, 18.0), egui::Sense::hover());

                ui.painter().text(
                    room.left_center(),
                    Align2::LEFT_CENTER,
                    *name,
                    theme::body(theme::SMALL),
                    DIM,
                );
                ui.add(egui::Label::new(RichText::new(value).color(BONE)).wrap());
            });
        }
    });
}

pub(crate) fn show(ui: &mut Ui, context: &Facts<'_>, state: &mut State, requests: &mut Vec<Request>) {
    let Some(card) = &context.model.card else {
        return;
    };
    let frame = (ui.input(|input| input.time) * FRAMES_A_SECOND) as usize;
    let picture = match card.picture {
        Picture::Person(job) => context.art.person(job, frame),
        Picture::Building(kind) => context.art.building(kind),
        Picture::Rift(kind) => context.art.broken(kind, frame),
    };

    head(ui, state, picture, card);
    ui.add_space(theme::GAP);
    widgets::dim(ui, card.about);

    for warning in &card.warnings {
        ui.add(egui::Label::new(RichText::new(*warning).color(EMBER)).wrap());
    }

    for one in &card.meters {
        meter(ui, one);
    }

    for one in &card.sections {
        section(ui, one);
    }

    ui.add_space(theme::GAP);
    ui.separator();

    match &card.deeds {
        Deeds::Person { id, job } => person(ui, context, state, (*id, *job), requests),
        Deeds::Building { id, razing, hearth } => {
            building(ui, state, (*id, *razing, *hearth), requests);
        }
        Deeds::Rift(broken) => rift(ui, broken, state.speed == 0, requests),
    }
}

fn button(ui: &mut Ui, label: &str, blocked: Option<&str>, tip: &str) -> bool {
    ui.add_enabled_ui(blocked.is_none(), |ui| {
        let response = widgets::button(ui, label, false);
        let mut lines = vec![tip];

        lines.extend(blocked);

        widgets::tip(response, label, &lines).clicked()
    })
    .inner
}

/// The job on the left, following on the right.
fn person(
    ui: &mut Ui,
    context: &Facts<'_>,
    state: &mut State,
    (who, held): (u32, Job),
    requests: &mut Vec<Request>,
) {
    ui.horizontal(|ui| {
        widgets::dim(ui, "Job");
        egui::ComboBox::from_id_salt("job")
            .selected_text(held.def().name)
            .width(140.0)
            .show_ui(ui, |ui| {
                for job in Job::ALL {
                    let def = job.def();
                    let known = def.age <= context.model.age;
                    let choice = ui.add_enabled(known, egui::Button::selectable(job == held, def.name));

                    if widgets::tip(choice, def.name, &[def.hint]).clicked() && job != held {
                        requests.push(Request::Assign { who, job });
                    }
                }
            });
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            let follow = widgets::button(ui, "Follow", state.follow);

            if widgets::tip(follow, "Follow", &["The view goes with them"]).clicked() {
                state.follow = !state.follow;
            }
        });
    });
}

fn building(
    ui: &mut Ui,
    state: &mut State,
    (id, razing, hearth): (u32, bool, bool),
    requests: &mut Vec<Request>,
) {
    ui.horizontal(|ui| {
        if hearth {
            if widgets::button(ui, "Ages", false).clicked() {
                state.toggle(Panel::Research);
            }

            if widgets::button(ui, "Stores", false).clicked() {
                state.toggle(Panel::Stores);
            }

            return;
        }

        // What takes away stands apart, at the far end.
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            let (label, tip) = if razing {
                ("Keep it", "Calls the removal off")
            } else {
                (
                    "Remove",
                    "A site not begun is called off; the rest is taken down by builders",
                )
            };

            if button(ui, label, None, tip) {
                requests.push(Request::Remove(id));
            }
        });
    });
}

fn rift(ui: &mut Ui, broken: &Broken, paused: bool, requests: &mut Vec<Request>) {
    let paused = paused.then_some("Not while paused");
    let id = broken.id;
    let mut ask = |dealing| requests.push(Request::Rift { id, dealing });
    let price = format!("{}: {}", broken.pay, broken.price);

    if broken.visit {
        ui.horizontal(|ui| {
            if button(ui, &price, paused.or(broken.no_pay), "Two more to feed and house") {
                ask(Dealing::Pay);
            }

            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                if button(ui, "Send away", paused, "Nothing is lost, or gained") {
                    ask(Dealing::Dismiss);
                }
            });
        });

        return;
    }

    ui.horizontal(|ui| {
        if button(
            ui,
            "Send one",
            paused.or(broken.no_send),
            "Wardens, priests, weavers or the unassigned. One warden's worth holds it still",
        ) {
            ask(Dealing::Send);
        }

        let none = (broken.sent == 0).then_some("Nobody has been sent");

        if button(ui, "Call one back", none, "They return to their work") {
            ask(Dealing::Recall);
        }
    });

    // The quick way, which gives nothing, is kept apart.
    if button(
        ui,
        &price,
        paused.or(broken.no_pay),
        "Ends it at once and brings nothing. Each one bought makes the next dearer",
    ) {
        ask(Dealing::Pay);
    }
}
