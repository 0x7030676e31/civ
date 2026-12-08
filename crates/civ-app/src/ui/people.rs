//! The people panel: how many hold each job, and who they are.

use civ_content::job::Job;
use eframe::egui::{self, Align, Layout, RichText, Ui, vec2};

use super::{
    Facts, Request, Subject,
    art::Icon,
    theme::{self, DIM},
    widgets,
};

/// The width of the column of jobs, and the least a panel needs to set the people beside it.
const JOBS: f32 = 236.0;
const TWO_COLUMNS: f32 = 480.0;
/// The height of a job's row.
const ROW: f32 = 28.0;

pub(crate) fn show(ui: &mut Ui, context: &Facts<'_>, requests: &mut Vec<Request>) {
    if ui.available_width() >= TWO_COLUMNS {
        ui.horizontal_top(|ui| {
            ui.allocate_ui_with_layout(vec2(JOBS, 0.0), Layout::top_down(Align::Min), |ui| {
                ui.set_width(JOBS);
                jobs(ui, context, requests);
            });
            ui.add_space(theme::MARGIN);
            ui.vertical(|ui| villagers(ui, context, requests));
        });
    } else {
        jobs(ui, context, requests);
        ui.separator();
        villagers(ui, context, requests);
    }
}

fn jobs(ui: &mut Ui, context: &Facts<'_>, requests: &mut Vec<Request>) {
    let model = context.model;
    let held = model.jobs();
    let idle = held.get(&Job::Idle).copied().unwrap_or(0);

    ui.horizontal(|ui| {
        widgets::heading(ui, "Jobs");
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            widgets::dim(ui, &format!("{idle} unassigned"));
        });
    });

    for job in Job::ALL.into_iter().filter(|&job| job != Job::Idle) {
        let def = job.def();
        let count = held.get(&job).copied().unwrap_or(0);
        let locked = def.age > model.age;

        let row = vec2(ui.available_width(), ROW);

        ui.allocate_ui_with_layout(row, Layout::left_to_right(Align::Center), |ui| {
            ui.set_min_size(row);

            let name = RichText::new(def.name);
            let label = ui.label(if locked { name.color(DIM) } else { name });
            let later = format!("From age {}", def.age.def().numeral);

            if locked {
                widgets::tip(label, def.name, &[def.hint, &later]);
            } else {
                widgets::tip(label, def.name, &[def.hint]);
            }

            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                ui.add_enabled_ui(!locked && idle > 0, |ui| {
                    let more = widgets::button(ui, "+", false);

                    let why = if locked {
                        later.as_str()
                    } else {
                        "Nobody is unassigned"
                    };
                    let title = format!("One more {}", def.name);
                    let note = if !locked && idle > 0 {
                        "Takes somebody unassigned"
                    } else {
                        why
                    };

                    if widgets::tip(more, &title, &[note]).clicked() {
                        requests.push(Request::Reassign { job, into: true });
                    }
                });
                ui.add_sized(
                    vec2(20.0, 20.0),
                    egui::Label::new(RichText::new(count.to_string()).font(theme::bold(theme::BODY))),
                );
                ui.add_enabled_ui(count > 0, |ui| {
                    let fewer = widgets::button(ui, "−", false);

                    let title = format!("One fewer {}", def.name);
                    let note = if count > 0 {
                        "The least practised goes back to the unassigned"
                    } else {
                        "Nobody holds this job"
                    };

                    if widgets::tip(fewer, &title, &[note]).clicked() {
                        requests.push(Request::Reassign { job, into: false });
                    }
                });
            });
        });
    }
}

fn villagers(ui: &mut Ui, context: &Facts<'_>, requests: &mut Vec<Request>) {
    widgets::heading(ui, "People");

    for villager in &context.model.villagers {
        let job = villager.job.def().name;

        let row = ui.horizontal(|ui| {
            widgets::picture(ui, context.art.icon(Icon::People), 2.0);
            ui.vertical(|ui| {
                ui.spacing_mut().item_spacing.y = 0.0;
                ui.horizontal_wrapped(|ui| {
                    ui.label(RichText::new(villager.name).font(theme::bold(theme::BODY)));
                    widgets::dim(ui, &format!("{job} · level {}", villager.level));
                });
                widgets::dim(ui, villager.doing);
            });
        });
        let row = row
            .response
            .interact(egui::Sense::click())
            .on_hover_cursor(egui::CursorIcon::PointingHand);

        if widgets::tip(row, villager.name, &["Click to find them"]).clicked() {
            requests.push(Request::Look(Subject::Person(villager.id)));
        }
    }
}
