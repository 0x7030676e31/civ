//! The card at the right side about whatever has been clicked. From the top: its picture with name and state,
//! the way to close it in the corner, what it is, anything wrong, what is under way, the facts in short
//! sections, and what can be done along the foot.

use civ_content::job::Job;
use civ_sim::{Command, Dealing};
use eframe::egui::{self, Align, Align2, Layout, RichText, TextureHandle, Ui, vec2};

use super::{
    Facts, Panel, Request, State,
    inspect::{Card, Deeds, Meter, Offer, Picture, Section, Tone},
    model::Broken,
    theme::{self, AMBER, BEVEL, BONE, DIM, EMBER, INK, MEADOW, PANEL, SAND},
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
        // Somebody is always shown twice their size: what they carry may run off the frame.
        let shown = match card.picture {
            Picture::Person(_) => widgets::pixels(ui, picture, 2.0),
            Picture::Building(_)
            | Picture::Rift(_)
            | Picture::Beast(..)
            | Picture::Animal(..)
            | Picture::Place(..) => widgets::enlarged(ui, picture, FRAME - vec2(8.0, 8.0)),
        };
        let (frame, _) = ui.allocate_exact_size(FRAME, egui::Sense::hover());

        ui.painter()
            .extend(widgets::bevel(frame.shrink(theme::LINE), BEVEL, INK, INK));
        widgets::draw(
            &ui.painter().with_clip_rect(frame.shrink(2.0 * theme::LINE)),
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

pub(crate) fn show(
    ui: &mut Ui,
    context: &Facts<'_>,
    card: &Card,
    state: &mut State,
    requests: &mut Vec<Request>,
) {
    let frame = (context.clock * FRAMES_A_SECOND) as usize;
    let picture = match card.picture {
        Picture::Person(job) => context.art.person(job, frame),
        Picture::Building(kind) => context.art.building(kind),
        Picture::Rift(kind) => context.art.broken(kind, frame),
        Picture::Beast(species, breed) => context.art.beast(species, breed),
        Picture::Animal(species, gait) => context.art.animal(species, gait),
        Picture::Place(kind, country) => context.art.place(kind, country),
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
        Deeds::Building {
            id,
            razing,
            hearth,
            widening,
            offers,
        } => {
            offered(ui, offers, state.speed == 0, requests);
            building(ui, state, (*id, *razing, *hearth, *widening), requests);
        }
        Deeds::Rift(broken) => rift(ui, broken, state.speed == 0, requests),
        Deeds::Beast { id, spared } => beast(ui, state, (*id, *spared), requests),
        Deeds::Place => {}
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

/// How tall a job is in the list, and how tall the list may be before it scrolls.
const CHOICE: f32 = 36.0;
const CHOICES: f32 = 300.0;
/// The face of the job picker, and following beside it.
const PICKER: f32 = 190.0;

/// A job with somebody doing it, its name and, at the far end, a few words.
fn paint_job(
    painter: &egui::Painter,
    context: &Facts<'_>,
    rect: egui::Rect,
    (job, colour): (Job, egui::Color32),
    aside: &str,
) {
    let picture = context.art.person(job, 0);
    let size = picture.resolution_vec2();
    let at = egui::Rect::from_center_size(egui::pos2(rect.left() + 20.0, rect.center().y), size);
    let tint = if colour == BONE {
        egui::Color32::WHITE
    } else {
        egui::Color32::from_gray(90)
    };

    widgets::draw(painter, picture, at, tint);
    painter.text(
        egui::pos2(rect.left() + 38.0, rect.center().y),
        Align2::LEFT_CENTER,
        job.def().name,
        theme::body(theme::BODY),
        colour,
    );
    painter.text(
        egui::pos2(rect.right() - 10.0, rect.center().y),
        Align2::RIGHT_CENTER,
        aside,
        theme::body(theme::SMALL),
        DIM,
    );
}

/// The list unfolded from the picker: every job that can be imagined, with how many hold each.
fn choices(ui: &mut Ui, context: &Facts<'_>, (who, held): (u32, Job), requests: &mut Vec<Request>) {
    let holders = context.model.jobs();

    egui::ScrollArea::vertical().max_height(CHOICES).show(ui, |ui| {
        ui.spacing_mut().item_spacing.y = 1.0;

        for job in Job::ALL {
            let def = job.def();

            if def.age as usize > context.model.age as usize + 1 {
                continue;
            }

            let known = def.age <= context.model.age;
            let aside = if known {
                holders.get(&job).copied().unwrap_or(0).to_string()
            } else {
                format!("Age {}", def.age.def().numeral)
            };

            ui.add_enabled_ui(known, |ui| {
                let size = vec2(ui.available_width(), CHOICE);
                let choice = widgets::row(ui, size, job == held, def.name, |painter, rect, colour| {
                    paint_job(painter, context, rect, (job, colour), &aside);
                });

                if widgets::tip(choice, def.name, &[def.hint]).clicked() && job != held {
                    requests.push(Request::Assign { who, job });
                }
            });
        }
    });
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
        let face = widgets::press(ui, vec2(PICKER, CHOICE - 4.0), false, |painter, rect, colour| {
            paint_job(
                painter,
                context,
                rect.with_max_x(rect.right() - 18.0),
                (held, colour),
                "",
            );

            // A chevron, pointing down at what unfolds.
            let middle = egui::pos2(rect.right() - 14.0, rect.center().y);

            painter.add(egui::Shape::line(
                vec![
                    middle + vec2(-5.0, -2.0),
                    middle + vec2(0.0, 3.0),
                    middle + vec2(5.0, -2.0),
                ],
                egui::Stroke::new(theme::LINE, colour),
            ));
        });
        let face = widgets::named(face, "Change job");

        egui::Popup::from_toggle_button_response(&face)
            .frame(
                egui::Frame::new()
                    .fill(PANEL)
                    .stroke(egui::Stroke::new(theme::LINE, INK))
                    .inner_margin(4),
            )
            .width(PICKER)
            .show(|ui| {
                ui.set_width(PICKER);
                choices(ui, context, (who, held), requests);
            });

        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            let follow = widgets::button(ui, "Follow", state.follow);

            if widgets::tip(follow, "Follow", &["The view goes with them"]).clicked() {
                state.follow = !state.follow;
            }
        });
    });
}

/// Whether anyone should go after a beast, and following it about.
fn beast(ui: &mut Ui, state: &mut State, (id, spared): (u32, bool), requests: &mut Vec<Request>) {
    ui.horizontal(|ui| {
        for (label, leave, tip) in [
            ("Leave it be", true, "Hunters and wardens keep away from it"),
            (
                "Hunt it",
                false,
                "Hunters and wardens go after it when it comes near enough",
            ),
        ] {
            let choice = widgets::button(ui, label, spared == leave);

            if widgets::tip(choice, label, &[tip]).clicked() && spared != leave {
                requests.push(Request::Order(Command::Spare { id, spared: leave }));
            }
        }

        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            let follow = widgets::button(ui, "Follow", state.follow);

            if widgets::tip(follow, "Follow", &["The view goes with it"]).clicked() {
                state.follow = !state.follow;
            }
        });
    });
}

/// What a building offers besides being taken down.
fn offered(ui: &mut Ui, offers: &[Offer], paused: bool, requests: &mut Vec<Request>) {
    if offers.is_empty() {
        return;
    }

    ui.horizontal_wrapped(|ui| {
        for offer in offers {
            // Nothing is paid for while time stands still.
            let paying = matches!(offer.command, Command::Feed { .. } | Command::Settle { .. });
            let blocked = offer.blocked.or((paused && paying).then_some("Not while paused"));

            if button(ui, &offer.label, blocked, &offer.tip) {
                requests.push(Request::Order(offer.command));
            }
        }
    });
}

fn building(
    ui: &mut Ui,
    state: &mut State,
    (id, razing, hearth, widening): (u32, bool, bool, bool),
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
            let (label, tip) = if widening {
                ("Stop widening", "What was brought goes back into store")
            } else if razing {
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

/// How tall a choice about something broken out is.
const ACTION: f32 = 32.0;

/// A choice laid out as a line: what it does, a word on what comes of it, and what it costs at the end.
fn action(
    ui: &mut Ui,
    (title, about, price): (&str, &str, &str),
    (name, more): (&str, Option<&str>),
    blocked: Option<&str>,
) -> bool {
    ui.add_enabled_ui(blocked.is_none(), |ui| {
        let width = ui.available_width() - 4.0;
        // What it does takes as many lines as it needs, and the row grows to hold them.
        let told = ui
            .painter()
            .layout(about.to_owned(), theme::body(theme::SMALL), DIM, width - 24.0);
        let size = vec2(width, ACTION + told.size().y);
        let response = widgets::row(ui, size, false, name, |painter, rect, colour| {
            let painter = painter.with_clip_rect(rect);
            let costly = if colour == BONE { AMBER } else { DIM };
            let end = painter.text(
                egui::pos2(rect.right() - 12.0, rect.top() + 14.0),
                Align2::RIGHT_CENTER,
                price,
                theme::bold(theme::SMALL),
                costly,
            );

            painter.with_clip_rect(rect.with_max_x(end.left() - 8.0)).text(
                egui::pos2(rect.left() + 12.0, rect.top() + 14.0),
                Align2::LEFT_CENTER,
                title,
                theme::bold(theme::BODY),
                colour,
            );
            painter.galley(
                egui::pos2(rect.left() + 12.0, rect.top() + 25.0),
                told.clone(),
                DIM,
            );
        });
        let mut lines = vec![more.unwrap_or(about)];

        lines.extend(blocked);

        widgets::tip(response, title, &lines).clicked()
    })
    .inner
}

/// How many are at it, with a button either side to call one back or send another.
fn helpers(ui: &mut Ui, broken: &Broken, paused: Option<&str>, ask: &mut impl FnMut(Dealing)) {
    let none = (broken.sent == 0).then_some("Nobody has been sent");
    let step = |ui: &mut Ui, sign: &str, name: &str, blocked: Option<&str>, tip: &str| {
        ui.add_enabled_ui(blocked.is_none(), |ui| {
            let response = widgets::press(ui, vec2(32.0, 26.0), false, |painter, rect, colour| {
                painter.text(
                    rect.center(),
                    Align2::CENTER_CENTER,
                    sign,
                    theme::bold(theme::LARGE),
                    colour,
                );
            });
            let mut lines = vec![tip];

            lines.extend(blocked);

            widgets::tip(widgets::named(response, name), name, &lines).clicked()
        })
        .inner
    };

    ui.horizontal(|ui| {
        ui.label(RichText::new("Helpers").font(theme::bold(theme::BODY)));
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            let send = "Wardens, priests, weavers or the unassigned. One warden's worth holds it still";

            if step(ui, "+", "Send one", paused.or(broken.no_send), send) {
                ask(Dealing::Send);
            }

            let count = RichText::new(broken.sent.to_string()).font(theme::bold(theme::LARGE));

            ui.add_sized(vec2(28.0, 26.0), egui::Label::new(count));

            if step(ui, "−", "Call one back", none, "They return to their work") {
                ask(Dealing::Recall);
            }
        });
    });
}

fn rift(ui: &mut Ui, broken: &Broken, paused: bool, requests: &mut Vec<Request>) {
    let paused = paused.then_some("Not while paused");
    let id = broken.id;
    let mut ask = |dealing| requests.push(Request::Rift { id, dealing });
    let bought = format!("{}: {}", broken.pay, broken.price);

    ui.spacing_mut().item_spacing.y = theme::GAP;

    if broken.visit {
        let take = (broken.pay, "Two more to feed and house", broken.price.as_str());

        if action(ui, take, (&bought, None), paused.or(broken.no_pay)) {
            ask(Dealing::Pay);
        }

        let leave = ("Send them away", "Nothing is lost, or gained", "");

        if action(ui, leave, ("Send away", None), paused) {
            ask(Dealing::Dismiss);
        }

        return;
    }

    if broken.anchored {
        let close = ("Close it", "Nothing more comes of it", "");

        if action(ui, close, ("Close it", None), paused) {
            ask(Dealing::Close);
        }

        return;
    }

    helpers(ui, broken, paused, &mut ask);

    if let Some(gift) = broken.holds
        && action(
            ui,
            ("Anchor it", "Hold it open and take its gift", "8 Flux"),
            ("Anchor: 8 Flux", Some(gift)),
            paused.or(broken.no_anchor),
        )
    {
        ask(Dealing::Anchor);
    }

    let ends = (
        broken.pay,
        "Ends at once and brings nothing",
        broken.price.as_str(),
    );

    if action(ui, ends, (&bought, None), paused.or(broken.no_pay)) {
        ask(Dealing::Pay);
    }
}
