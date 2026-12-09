//! The pieces panels are built from: bevelled frames and buttons, pixel pictures, meters and tooltips.

use eframe::egui::{
    self, Align2, Color32, CornerRadius, Painter, Rect, Response, Sense, Shape, TextureHandle, Ui, Vec2, vec2,
};

use super::theme::{self, AMBER, BEVEL, BONE, BUTTON, DIM, HOVER, INK, LINE, MARGIN, PANEL, STONE};

/// A rectangle with an ink line round it, lit along the top and left and shaded along the bottom and right.
pub(crate) fn bevel(rect: Rect, face: Color32, lit: Color32, shaded: Color32) -> Vec<Shape> {
    let fill = |rect: Rect, colour: Color32| Shape::rect_filled(rect, CornerRadius::ZERO, colour);
    let (left, right, top, bottom) = (rect.left(), rect.right(), rect.top(), rect.bottom());
    let band =
        |x0: f32, y0: f32, x1: f32, y1: f32| Rect::from_min_max(egui::pos2(x0, y0), egui::pos2(x1, y1));

    vec![
        fill(rect.expand(LINE), INK),
        fill(rect, face),
        // No edge reaches into the two corners where light meets shade, or a speck of one shows past the
        // other.
        fill(band(left, top, right - LINE, top + LINE), lit),
        fill(band(left, top, left + LINE, bottom - LINE), lit),
        fill(band(left + LINE, bottom - LINE, right, bottom), shaded),
        fill(band(right - LINE, top + LINE, right, bottom), shaded),
    ]
}

/// A panel holding something.
pub(crate) fn panel<R>(ui: &mut Ui, add: impl FnOnce(&mut Ui) -> R) -> egui::InnerResponse<R> {
    // The frame is drawn once its size is known, behind what it holds.
    let behind = ui.painter().add(Shape::Noop);
    let inner = egui::Frame::new()
        .inner_margin(MARGIN)
        .outer_margin(LINE)
        .show(ui, add);
    let rect = inner.response.rect.shrink(LINE);

    ui.painter()
        .set(behind, Shape::Vec(bevel(rect, PANEL, BEVEL, INK)));

    inner
}

/// A button of a given size, whose face `paint` draws on. `active` shows it pressed in.
pub(crate) fn press(
    ui: &mut Ui,
    size: Vec2,
    active: bool,
    paint: impl FnOnce(&Painter, Rect, Color32),
) -> Response {
    let (rect, response) = ui.allocate_exact_size(size + vec2(2.0 * LINE, 2.0 * LINE), Sense::click());
    let rect = rect.shrink(LINE);

    if ui.is_rect_visible(rect) {
        let enabled = ui.is_enabled();
        let down = active || (enabled && response.is_pointer_button_down_on());
        let face = if enabled && response.hovered() {
            HOVER
        } else {
            BUTTON
        };
        let (lit, shaded) = if down { (INK, STONE) } else { (STONE, INK) };

        ui.painter().extend(bevel(rect, face, lit, shaded));

        let text = if enabled { BONE } else { DIM };
        let sunk = if down { vec2(0.0, 1.0) } else { Vec2::ZERO };

        paint(ui.painter(), rect.translate(sunk), text);
    }

    response.on_hover_cursor(egui::CursorIcon::PointingHand)
}

/// A row of a list that can be chosen from: it lifts under the pointer, and the chosen one is sunk with a
/// stripe down its side. `paint` draws on it, given the colour for its words.
pub(crate) fn row(
    ui: &mut Ui,
    size: Vec2,
    chosen: bool,
    label: &str,
    paint: impl FnOnce(&Painter, Rect, Color32),
) -> Response {
    let (rect, response) = ui.allocate_exact_size(size, Sense::click());
    let enabled = ui.is_enabled();

    if ui.is_rect_visible(rect) {
        let lifted = enabled && response.hovered();
        let face = if lifted {
            HOVER
        } else if chosen {
            BEVEL
        } else {
            BUTTON.gamma_multiply(0.45)
        };
        let (lit, shaded) = if chosen { (INK, STONE) } else { (face, INK) };

        ui.painter()
            .extend(bevel(rect.shrink(LINE / 2.0), face, lit, shaded));

        if chosen {
            let stripe =
                Rect::from_min_size(rect.min + vec2(LINE, LINE), vec2(3.0, rect.height() - 2.0 * LINE));

            ui.painter().rect_filled(stripe, CornerRadius::ZERO, AMBER);
        }

        paint(ui.painter(), rect, if enabled { BONE } else { DIM });
    }

    named(response, label).on_hover_cursor(egui::CursorIcon::PointingHand)
}

/// A button with a word on it.
pub(crate) fn button(ui: &mut Ui, label: &str, active: bool) -> Response {
    let font = theme::body(theme::BODY);
    let width = ui
        .painter()
        .layout_no_wrap(label.to_owned(), font.clone(), BONE)
        .size()
        .x;
    let response = press(ui, vec2(width + 18.0, 24.0), active, |painter, rect, colour| {
        painter.text(rect.center(), Align2::CENTER_CENTER, label, font, colour);
    });

    named(response, label)
}

/// A button with a picture before its word.
pub(crate) fn picture_button(ui: &mut Ui, picture: &TextureHandle, label: &str, active: bool) -> Response {
    let font = theme::body(theme::BODY);
    let width = ui
        .painter()
        .layout_no_wrap(label.to_owned(), font.clone(), BONE)
        .size()
        .x;
    let size = pixels(ui, picture, 2.0);
    let response = press(
        ui,
        vec2(size.x + width + 24.0, 24.0),
        active,
        |painter, rect, colour| {
            let at = Rect::from_center_size(
                egui::pos2(rect.left() + 8.0 + size.x / 2.0, rect.center().y),
                size,
            );

            draw(painter, picture, at, Color32::WHITE);
            painter.text(
                egui::pos2(at.right() + 6.0, rect.center().y),
                Align2::LEFT_CENTER,
                label,
                font,
                colour,
            );
        },
    );

    named(response, label)
}

/// A button with only a picture, which says its word in a tooltip.
pub(crate) fn icon_button(ui: &mut Ui, picture: &TextureHandle, label: &str, active: bool) -> Response {
    let size = pixels(ui, picture, 2.0);
    let response = press(ui, vec2(size.x + 12.0, 24.0), active, |painter, rect, _| {
        let at = Rect::from_center_size(rect.center(), size);

        draw(painter, picture, at, Color32::WHITE);
    });

    named(response, label).on_hover_text(label)
}

/// Tells screen readers and tests what a hand drawn button is called.
pub(crate) fn named(response: Response, label: &str) -> Response {
    response.widget_info(|| egui::WidgetInfo::labeled(egui::Role::Button, true, label));

    response
}

/// The size in points at which a picture shows each of its pixels as a whole number of screen pixels, as near
/// as may be to `scale` points a pixel.
pub(crate) fn pixels(ui: &Ui, picture: &TextureHandle, scale: f32) -> Vec2 {
    let per_point = ui.ctx().pixels_per_point();
    let whole = (scale * per_point).round().max(1.0);

    picture.resolution_vec2() * (whole / per_point)
}

/// The largest size, in whole screen pixels a pixel, at which a picture fits a box. Never less than one.
pub(crate) fn fitted(ui: &Ui, picture: &TextureHandle, room: Vec2) -> Vec2 {
    let per_point = ui.ctx().pixels_per_point();
    let size = picture.resolution_vec2();
    let most = (room.x * per_point / size.x).min(room.y * per_point / size.y);
    let whole = most.floor().clamp(1.0, per_point.ceil().max(1.0));

    size * (whole / per_point)
}

/// The size at which a picture best fills a box, still a whole number of screen pixels to each of its own.
pub(crate) fn enlarged(ui: &Ui, picture: &TextureHandle, room: Vec2) -> Vec2 {
    let per_point = ui.ctx().pixels_per_point();
    let size = picture.resolution_vec2();
    let most = (room.x * per_point / size.x).min(room.y * per_point / size.y);

    size * (most.floor().max(1.0) / per_point)
}

pub(crate) fn draw(painter: &Painter, picture: &TextureHandle, rect: Rect, tint: Color32) {
    let whole = Rect::from_min_max(egui::pos2(0.0, 0.0), egui::pos2(1.0, 1.0));
    let per_point = painter.ctx().pixels_per_point();
    // On the screen's pixel grid, or the picture's pixels would not be square.
    let corner = egui::pos2(
        (rect.left() * per_point).round() / per_point,
        (rect.top() * per_point).round() / per_point,
    );

    painter.image(
        picture.id(),
        Rect::from_min_size(corner, rect.size()),
        whole,
        tint,
    );
}

/// A picture on its own.
pub(crate) fn picture(ui: &mut Ui, picture: &TextureHandle, scale: f32) -> Response {
    let (rect, response) = ui.allocate_exact_size(pixels(ui, picture, scale), Sense::hover());

    draw(ui.painter(), picture, rect, Color32::WHITE);

    response
}

/// A bar filled from the left.
pub(crate) fn meter(ui: &mut Ui, width: f32, fraction: f32, colour: Color32) {
    let (rect, _) = ui.allocate_exact_size(vec2(width, 8.0), Sense::hover());
    let filled = Rect::from_min_size(rect.min, vec2(width * fraction.clamp(0.0, 1.0), rect.height()));

    ui.painter()
        .rect_filled(rect.expand(LINE), CornerRadius::ZERO, INK);
    ui.painter().rect_filled(rect, CornerRadius::ZERO, BEVEL);
    ui.painter().rect_filled(filled, CornerRadius::ZERO, colour);
}

/// A tooltip: a heading and lines under it. It shows over what is greyed out as well, which is when it is
/// wanted most.
pub(crate) fn tip(response: Response, heading: &str, lines: &[&str]) -> Response {
    let says = |ui: &mut Ui| {
        ui.set_max_width(280.0);
        ui.label(egui::RichText::new(heading).font(theme::bold(theme::BODY)));

        for line in lines {
            ui.label(egui::RichText::new(*line).font(theme::body(theme::SMALL)));
        }
    };

    response.on_hover_ui(says).on_disabled_hover_ui(says)
}

pub(crate) fn heading(ui: &mut Ui, text: &str) {
    ui.label(egui::RichText::new(text).font(theme::bold(theme::LARGE)));
}

pub(crate) fn dim(ui: &mut Ui, text: &str) {
    ui.add(egui::Label::new(egui::RichText::new(text).color(DIM)).wrap());
}
