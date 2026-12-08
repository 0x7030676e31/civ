//! The card at the right side about whatever has been clicked: its picture, how it is, and what can be done.

use civ_content::job::Job;
use civ_sim::Dealing;
use eframe::egui::{self, Align, Layout, RichText, TextureHandle, Ui, vec2};

use super::{
    Facts, Panel, Request, State,
    model::{Broken, Card, House, Person},
    theme::{self, AMBER, EMBER, MEADOW, SAND},
    widgets,
};

/// How wide the card is, in points.
pub(crate) const WIDTH: f32 = 316.0;
/// The room for the picture at its head.
const PICTURE: egui::Vec2 = vec2(96.0, 96.0);
/// Pictures of things that move go through their frames this fast, a second.
const FRAMES_A_SECOND: f64 = 7.0;

/// The picture, the name and what it is, and the way to close the card.
fn head(ui: &mut Ui, state: &mut State, picture: &TextureHandle, name: &str, kind: &str) {
    ui.horizontal(|ui| {
        let shown = widgets::enlarged(ui, picture, PICTURE);
        let (room, _) = ui.allocate_exact_size(PICTURE, egui::Sense::hover());

        widgets::draw(
            ui.painter(),
            picture,
            egui::Rect::from_center_size(room.center(), shown),
            egui::Color32::WHITE,
        );
        ui.add_space(theme::GAP);
        ui.vertical(|ui| {
            ui.add(egui::Label::new(RichText::new(name).font(theme::bold(theme::LARGE)).color(AMBER)).wrap());
            widgets::dim(ui, kind);

            if widgets::button(ui, "Close", false).clicked() {
                state.look = None;
            }
        });
    });
    ui.separator();
}

/// One fact: what it is about, and the fact.
fn fact(ui: &mut Ui, name: &str, value: &str) {
    ui.horizontal_top(|ui| {
        ui.allocate_ui_with_layout(vec2(80.0, 18.0), Layout::left_to_right(Align::Min), |ui| {
            ui.set_width(80.0);
            widgets::dim(ui, name);
        });
        ui.add(egui::Label::new(value).wrap());
    });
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

pub(crate) fn show(ui: &mut Ui, context: &Facts<'_>, state: &mut State, requests: &mut Vec<Request>) {
    let frame = (ui.input(|input| input.time) * FRAMES_A_SECOND) as usize;

    match &context.model.card {
        Some(Card::Person(person)) => {
            let picture = context.art.person(person.job, frame);

            head(ui, state, picture, person.name, person.job.def().name);
            about_person(ui, context, state, person, requests);
        }
        Some(Card::Building(house)) => {
            let picture = context.art.building(house.kind);

            head(ui, state, picture, house.kind.def().name, house.age);
            about_building(ui, state, house, requests);
        }
        Some(Card::Rift(broken)) => {
            let picture = context.art.broken(broken.kind, frame);

            head(ui, state, picture, broken.name, &broken.whereabouts);
            about_rift(ui, broken, state.speed == 0, requests);
        }
        None => {}
    }
}

fn about_person(
    ui: &mut Ui,
    context: &Facts<'_>,
    state: &mut State,
    person: &Person,
    requests: &mut Vec<Request>,
) {
    fact(ui, "Doing", person.doing);
    fact(ui, "Carrying", &person.carrying);

    if let Some(inside) = person.inside {
        fact(ui, "Inside", inside);
    }

    if person.hurt {
        ui.label(RichText::new("Injured: another blow could be the last").color(EMBER));
    } else {
        fact(ui, "Health", "Well");
    }

    ui.horizontal(|ui| {
        widgets::dim(ui, "Job");
        egui::ComboBox::from_id_salt("job")
            .selected_text(person.job.def().name)
            .show_ui(ui, |ui| {
                for job in Job::ALL {
                    let def = job.def();
                    let known = def.age <= context.model.age;
                    let choice = ui.add_enabled(known, egui::Button::selectable(job == person.job, def.name));

                    if widgets::tip(choice, def.name, &[def.hint]).clicked() && job != person.job {
                        requests.push(Request::Assign { who: person.id, job });
                    }
                }
            });
    });
    widgets::dim(ui, person.job.def().hint);
    ui.horizontal(|ui| {
        let following = widgets::button(ui, "Follow", state.follow);

        if widgets::tip(
            following,
            "Follow",
            &["The view goes with them until it is dragged"],
        )
        .clicked()
        {
            state.follow = !state.follow;
        }
    });
}

fn about_building(ui: &mut Ui, state: &mut State, house: &House, requests: &mut Vec<Request>) {
    ui.add(egui::Label::new(house.kind.def().use_text).wrap());

    for warning in &house.warnings {
        ui.label(RichText::new(*warning).color(EMBER));
    }

    if let Some((progress, delivered)) = &house.site {
        ui.label(format!("Built {:.0}%", progress * 100.0));
        widgets::meter(ui, ui.available_width() - 4.0, *progress as f32, SAND);
        widgets::dim(ui, delivered);
    }

    for (name, value) in &house.facts {
        fact(ui, name, value);
    }

    ui.separator();
    ui.horizontal(|ui| {
        if house.hearth {
            if widgets::button(ui, "Ages", false).clicked() {
                state.toggle(Panel::Research);
            }

            if widgets::button(ui, "Stores", false).clicked() {
                state.toggle(Panel::Stores);
            }
        } else {
            let (label, tip) = if house.razing {
                ("Keep it", "Calls the removal off")
            } else {
                (
                    "Remove",
                    "A site not begun is called off; the rest is taken down by builders",
                )
            };

            if button(ui, label, None, tip) {
                requests.push(Request::Remove(house.id));
            }
        }
    });
}

fn about_rift(ui: &mut Ui, broken: &Broken, paused: bool, requests: &mut Vec<Request>) {
    let width = ui.available_width() - 4.0;
    let paused = paused.then_some("Not while paused");
    let id = broken.id;
    let mut ask = |dealing| requests.push(Request::Rift { id, dealing });

    ui.add(egui::Label::new(broken.text).wrap());

    if !broken.visit {
        ui.label(format!("Ripeness {:.0}%", broken.strength * 100.0));
        widgets::meter(ui, width, broken.strength as f32, EMBER);
        ui.label(format!("Contained {:.0}%", broken.contained * 100.0));
        widgets::meter(ui, width, broken.contained as f32, MEADOW);
    }

    widgets::dim(ui, broken.threat);
    ui.separator();

    if !broken.visit {
        widgets::dim(
            ui,
            &format!("{} sent. One warden's worth holds it still.", broken.sent),
        );
    }

    ui.horizontal_wrapped(|ui| {
        let price = format!("{}: {}", broken.pay, broken.price);

        if broken.visit {
            if button(ui, &price, paused.or(broken.no_pay), "Two more to feed and house") {
                ask(Dealing::Pay);
            }

            if button(ui, "Send them away", paused, "Nothing is lost, or gained") {
                ask(Dealing::Dismiss);
            }

            return;
        }

        if button(
            ui,
            "Send one",
            paused.or(broken.no_send),
            "Wardens, priests, weavers or the unassigned. Brings something back",
        ) {
            ask(Dealing::Send);
        }

        let none = (broken.sent == 0).then_some("Nobody has been sent");

        if button(ui, "Call one back", none, "They return to their work") {
            ask(Dealing::Recall);
        }

        if button(
            ui,
            &price,
            paused.or(broken.no_pay),
            "Ends it at once and brings nothing. Each one bought makes the next dearer",
        ) {
            ask(Dealing::Pay);
        }
    });
}
