//! What wants telling, down the left under the day: a card for each thing broken out, which stays until it
//! ends or is waved away, and the news, a note at a time. The cards serve as the list of anomalies elsewhere
//! too.

use std::collections::BTreeSet;

use eframe::egui::{
    self, Align, Align2, Color32, CornerRadius, Layout, Rect, RichText, Sense, Ui, pos2, vec2,
};

use super::{
    Facts, Request, Subject,
    model::{Broken, Message},
    theme::{self, AMBER, BEVEL, BONE, DIM, EMBER, GRASS, HOVER, INK, LINE, PANEL, RIFT, SAND},
    widgets,
};

/// How tall an anomaly's card is, the frame about its picture, and the cross that waves a thing away.
const HEIGHT: f32 = 72.0;
const FRAME: f32 = 58.0;
const CROSS: f32 = 18.0;
/// The room about what a note says.
const PADDING: i8 = 10;
/// Pictures of what moves go through their frames this fast, a second.
const FRAMES_A_SECOND: f64 = 7.0;

/// What the player has waved away. It is only a matter for the screen: the things themselves go on.
#[derive(Debug, Default)]
pub(crate) struct Dismissed {
    rifts: BTreeSet<u32>,
    /// By the moment each happened.
    news: BTreeSet<u64>,
}

/// A small cross to wave something away. Says whether it was pressed.
fn cross(ui: &mut Ui, at: Rect, id: egui::Id, name: &str) -> bool {
    let response = ui.interact(at, id, Sense::click());
    let response = widgets::named(response, name).on_hover_cursor(egui::CursorIcon::PointingHand);
    let colour = if response.hovered() { BONE } else { DIM };

    ui.painter().text(
        at.center(),
        Align2::CENTER_CENTER,
        "×",
        theme::bold(theme::LARGE),
        colour,
    );

    response.clicked()
}

/// One thing broken out: its picture, what and where it is, and how ripe it has grown or how many are at it.
pub(crate) fn anomaly(ui: &mut Ui, context: &Facts<'_>, broken: &Broken, width: f32) -> egui::Response {
    let (rect, response) = ui.allocate_exact_size(vec2(width, HEIGHT), Sense::click());
    let name = format!("{} · {}", broken.name, broken.whereabouts);
    let response = widgets::named(response, &name).on_hover_cursor(egui::CursorIcon::PointingHand);

    if !ui.is_rect_visible(rect) {
        return response;
    }

    let face = if response.hovered() { HOVER } else { PANEL };
    let inner = rect.shrink(LINE);

    ui.painter().extend(widgets::bevel(inner, face, BEVEL, INK));

    let edge = Rect::from_min_size(inner.min, vec2(4.0, inner.height()));
    let tone = if broken.visit { SAND } else { RIFT };

    ui.painter().rect_filled(edge, CornerRadius::ZERO, tone);

    let frame = Rect::from_min_size(
        pos2(inner.left() + 12.0, inner.center().y - FRAME / 2.0),
        vec2(FRAME, FRAME),
    );

    ui.painter().extend(widgets::bevel(frame, BEVEL, INK, INK));

    let step = (ui.input(|input| input.time) * FRAMES_A_SECOND) as usize;
    let picture = context.art.broken(broken.kind, step);
    let shown = widgets::enlarged(ui, picture, frame.size() - vec2(6.0, 6.0));

    widgets::draw(
        &ui.painter().with_clip_rect(frame),
        picture,
        Rect::from_center_size(frame.center(), shown),
        Color32::WHITE,
    );

    let words = frame.right() + 10.0;
    let painter = ui.painter().with_clip_rect(inner);

    painter.text(
        pos2(words, inner.top() + 15.0),
        Align2::LEFT_CENTER,
        broken.name,
        theme::bold(theme::BODY),
        BONE,
    );
    painter.text(
        pos2(words, inner.top() + 34.0),
        Align2::LEFT_CENTER,
        &broken.whereabouts,
        theme::body(theme::SMALL),
        DIM,
    );

    let foot = Rect::from_min_max(
        pos2(words, inner.bottom() - 12.0),
        pos2(inner.right() - 12.0, inner.bottom() - 7.0),
    );
    let tending = match broken.sent {
        0 => String::new(),
        sent => format!("{sent} sent"),
    };

    if broken.visit || broken.anchored {
        let says = if broken.anchored { "Held open" } else { "Waiting" };

        painter.text(
            pos2(words, foot.center().y),
            Align2::LEFT_CENTER,
            says,
            theme::body(theme::SMALL),
            SAND,
        );
    } else {
        // The bar of how ripe, with room after it for who is at it.
        let aside = if tending.is_empty() { 0.0 } else { 52.0 };
        let bar = foot.with_max_x(foot.right() - aside);
        let ripe = bar.with_max_x(bar.left() + bar.width() * broken.strength.clamp(0.0, 1.0));

        painter.rect_filled(bar.expand(LINE), CornerRadius::ZERO, INK);
        painter.rect_filled(bar, CornerRadius::ZERO, BEVEL);
        painter.rect_filled(ripe, CornerRadius::ZERO, EMBER);
        painter.text(
            pos2(foot.right(), foot.center().y),
            Align2::RIGHT_CENTER,
            tending,
            theme::body(theme::SMALL),
            AMBER,
        );
    }

    response
}

/// A piece of news: a mark of whether it is good or bad, and the words.
fn note(ui: &mut Ui, message: &Message, width: f32) -> bool {
    let tone = if message.bad { EMBER } else { GRASS };
    let shown = widgets::panel(ui, |ui| {
        ui.set_width(width);
        egui::Frame::new()
            .inner_margin(egui::Margin::symmetric(0, PADDING / 2))
            .show(ui, |ui| {
                ui.with_layout(Layout::left_to_right(Align::Center), |ui| {
                    let (badge, _) = ui.allocate_exact_size(vec2(20.0, 20.0), Sense::hover());
                    let mark = if message.bad { "!" } else { "+" };

                    ui.painter().extend(widgets::bevel(badge, tone, tone, INK));
                    ui.painter().text(
                        badge.center(),
                        Align2::CENTER_CENTER,
                        mark,
                        theme::bold(theme::BODY),
                        BONE,
                    );
                    ui.add_space(4.0);
                    ui.vertical(|ui| {
                        ui.set_width(width - 56.0);
                        ui.add(egui::Label::new(RichText::new(&message.text)).wrap());
                    });
                });
            });
    });
    let rect = shown.response.rect;
    let corner = Rect::from_min_size(
        pos2(rect.right() - CROSS - 8.0, rect.top() + 8.0),
        vec2(CROSS, CROSS),
    );

    cross(
        ui,
        corner,
        egui::Id::unique(("news", message.at)),
        "Dismiss the note",
    )
}

/// The anomalies and then the news, newest last.
pub(crate) fn show(
    ui: &mut Ui,
    context: &Facts<'_>,
    dismissed: &mut Dismissed,
    requests: &mut Vec<Request>,
    width: f32,
) {
    let model = context.model;

    // What is gone is forgotten, so that the same number can be told of again.
    dismissed
        .rifts
        .retain(|id| model.rifts.iter().any(|broken| broken.id == *id));
    dismissed
        .news
        .retain(|at| model.messages.iter().any(|message| message.at == *at));

    for broken in &model.rifts {
        if dismissed.rifts.contains(&broken.id) {
            continue;
        }

        let outer = width + 2.0 * (theme::MARGIN + 2.0 * LINE);
        let card = anomaly(ui, context, broken, outer);
        let corner = Rect::from_min_size(
            pos2(card.rect.right() - CROSS - 8.0, card.rect.top() + 6.0),
            vec2(CROSS, CROSS),
        );
        let name = format!("Dismiss {}", broken.name);

        if cross(ui, corner, egui::Id::unique(("rift", broken.id)), &name) {
            dismissed.rifts.insert(broken.id);
        } else if card.clicked() {
            requests.push(Request::Look(Subject::Rift(broken.id)));
        }
    }

    for message in &model.messages {
        // What has a card of its own is not also announced.
        let carded = message
            .about
            .is_some_and(|id| model.rifts.iter().any(|broken| broken.id == id));

        if carded || dismissed.news.contains(&message.at) {
            continue;
        }

        if note(ui, message, width) {
            dismissed.news.insert(message.at);
        }
    }
}
