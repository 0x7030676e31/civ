//! Where the picture looks. Positions are in art pixels, sizes of the window in screen pixels. Every control
//! only moves where the camera is going; the camera itself approaches that with exponential smoothing, which
//! feels the same at any frame rate. At rest one art pixel is a whole number of screen pixels.

use civ_core::math::smooth;

pub const MIN_ZOOM: u32 = 1;
pub const MAX_ZOOM: u32 = 8;

/// How fast the camera closes on where it is dragged or sent, on its zoom, and the keys on their full speed.
const FOLLOW_RATE: f64 = 18.0;
const ZOOM_RATE: f64 = 12.0;
const KEY_RATE: f64 = 9.0;
/// Keyboard panning speed, in screen pixels a second.
const KEY_SPEED: f64 = 760.0;
/// Gaps too small to see, at which smoothing is finished off: in zoom, art pixels and screen pixels a second.
const SAME_ZOOM: f64 = 0.002;
const SAME_PLACE: f64 = 0.05;
const STILL: f64 = 1.0;

/// What stays under the pointer while zooming: a spot of the world, and where it is on screen, measured from
/// the middle of the window.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Anchor {
    world: (f64, f64),
    offset: (f64, f64),
}

/// The middle of the view and how many screen pixels show one art pixel, now and where they are heading.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Camera {
    x: f64,
    y: f64,
    zoom: f64,
    to: (f64, f64),
    to_zoom: u32,
    /// How fast the keys are moving the view, in screen pixels a second.
    velocity: (f64, f64),
    anchor: Option<Anchor>,
}

/// One frame's worth of looking: which art pixels to draw and where they land on screen.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct View {
    /// The art pixel drawn at the top left of the scene.
    pub left: i64,
    pub top: i64,
    /// How many screen pixels the scene is moved up and left, so that the camera can rest between art
    /// pixels.
    pub shift: (u32, u32),
    /// Size of the scene in art pixels.
    pub scene: (u32, u32),
    /// Size of the window in screen pixels.
    pub size: (u32, u32),
    /// Screen pixels to an art pixel: a whole number except while the camera is zooming.
    pub zoom: f64,
}

impl View {
    /// The art pixel position shown at a screen pixel.
    pub fn world_at(&self, x: f64, y: f64) -> (f64, f64) {
        (
            self.left as f64 + (x + f64::from(self.shift.0)) / self.zoom,
            self.top as f64 + (y + f64::from(self.shift.1)) / self.zoom,
        )
    }
}

/// The first art pixel of an axis, and the screen pixels of it that fall outside the window.
fn axis(middle: f64, size: u32, zoom: f64) -> (i64, u32) {
    let exact = middle - f64::from(size) / (2.0 * zoom);
    let first = exact.floor();
    let shift = ((exact - first) * zoom).round();

    if shift >= zoom {
        (first as i64 + 1, 0)
    } else {
        (first as i64, shift as u32)
    }
}

impl Camera {
    pub fn new(x: f64, y: f64, zoom: u32) -> Self {
        let zoom = zoom.clamp(MIN_ZOOM, MAX_ZOOM);

        Self {
            x,
            y,
            zoom: f64::from(zoom),
            to: (x, y),
            to_zoom: zoom,
            velocity: (0.0, 0.0),
            anchor: None,
        }
    }

    /// The zoom it is at, or on its way to.
    pub fn zoom(&self) -> u32 {
        self.to_zoom
    }

    /// Where it is heading, in art pixels.
    pub fn heading(&self) -> (f64, f64) {
        self.to
    }

    pub fn view(&self, width: u32, height: u32) -> View {
        let (left, shift_x) = axis(self.x, width, self.zoom);
        let (top, shift_y) = axis(self.y, height, self.zoom);
        let across = |size: u32| (f64::from(size) / self.zoom).ceil() as u32 + 1;

        View {
            left,
            top,
            shift: (shift_x, shift_y),
            scene: (across(width), across(height)),
            size: (width, height),
            zoom: self.zoom,
        }
    }

    /// Sends it to look somewhere.
    pub fn go_to(&mut self, x: f64, y: f64) {
        self.anchor = None;
        self.to = (x, y);
    }

    /// Moves the view by a distance on screen: dragging the ground to the right looks to the left.
    pub fn drag(&mut self, dx: f64, dy: f64) {
        self.anchor = None;
        self.to.0 -= dx / self.zoom;
        self.to.1 -= dy / self.zoom;
    }

    /// Zooms some steps in or out, keeping whatever is under a screen pixel under it.
    pub fn zoom_at(&mut self, steps: i32, x: f64, y: f64, width: u32, height: u32) {
        let next = self
            .to_zoom
            .saturating_add_signed(steps)
            .clamp(MIN_ZOOM, MAX_ZOOM);

        if next == self.to_zoom {
            return;
        }

        let offset = (x - f64::from(width) / 2.0, y - f64::from(height) / 2.0);

        self.to_zoom = next;
        self.anchor = Some(Anchor {
            world: (self.x + offset.0 / self.zoom, self.y + offset.1 / self.zoom),
            offset,
        });
    }

    /// Lets time pass, with the keys pushing each way from -1 to 1. Says whether the view is still moving.
    pub fn update(&mut self, (steer_x, steer_y): (f64, f64), seconds: f64) -> bool {
        let pushed = steer_x != 0.0 || steer_y != 0.0;
        let gliding = |velocity: f64, steer: f64| {
            let next = smooth(velocity, steer * KEY_SPEED, KEY_RATE, seconds);

            if steer == 0.0 && next.abs() < STILL {
                0.0
            } else {
                next
            }
        };

        self.velocity = (
            gliding(self.velocity.0, steer_x),
            gliding(self.velocity.1, steer_y),
        );
        self.to.0 += self.velocity.0 / self.zoom * seconds;
        self.to.1 += self.velocity.1 / self.zoom * seconds;

        let goal = f64::from(self.to_zoom);

        self.zoom = smooth(self.zoom, goal, ZOOM_RATE, seconds);

        // Smoothing never quite arrives, so it is finished off once the gap cannot be seen.
        let zooming = (self.zoom - goal).abs() >= SAME_ZOOM;

        if !zooming {
            self.zoom = goal;
        }

        if let Some(anchor) = self.anchor {
            if pushed {
                self.anchor = None;
            } else {
                self.x = anchor.world.0 - anchor.offset.0 / self.zoom;
                self.y = anchor.world.1 - anchor.offset.1 / self.zoom;
                self.to = (self.x, self.y);

                if !zooming {
                    self.anchor = None;
                }

                return zooming;
            }
        }

        let closing = |at: f64, to: f64| {
            let next = smooth(at, to, FOLLOW_RATE, seconds);

            if (next - to).abs() < SAME_PLACE { to } else { next }
        };

        self.x = closing(self.x, self.to.0);
        self.y = closing(self.y, self.to.1);

        let away = (self.x - self.to.0).abs().max((self.y - self.to.1).abs());
        let speed = self.velocity.0.abs().max(self.velocity.1.abs());

        pushed || zooming || speed > 0.0 || away > 0.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Lets the camera come to rest, a frame at a time.
    fn settle(camera: &mut Camera) {
        for _ in 0..600 {
            if !camera.update((0.0, 0.0), 1.0 / 60.0) {
                return;
            }
        }

        panic!("the camera never came to rest: {camera:?}");
    }

    #[test]
    fn the_whole_window_is_covered_wherever_the_camera_stands() {
        for zoom in MIN_ZOOM..=MAX_ZOOM {
            for step in 0..40 {
                let mut camera = Camera::new(f64::from(step) * 0.173 - 3.0, f64::from(step) * -0.31, zoom);

                // At rest, and part of the way to the next zoom.
                for part in [false, true] {
                    if part {
                        camera.zoom_at(1, 10.0, 20.0, 641, 359);
                        camera.update((0.0, 0.0), 0.05);
                    }

                    let view = camera.view(641, 359);
                    let last =
                        |size: u32, shift: u32| ((f64::from(size - 1 + shift) + 0.5) / view.zoom) as u32;

                    assert!(f64::from(view.shift.0) < view.zoom && f64::from(view.shift.1) < view.zoom);
                    // The last screen pixel still falls inside the scene.
                    assert!(last(view.size.0, view.shift.0) < view.scene.0);
                    assert!(last(view.size.1, view.shift.1) < view.scene.1);
                }
            }
        }
    }

    #[test]
    fn the_middle_of_the_window_shows_where_the_camera_is() {
        let camera = Camera::new(100.25, -40.5, 4);
        let (x, y) = camera.view(800, 600).world_at(400.0, 300.0);

        assert!((x - 100.25).abs() < 0.25 && (y + 40.5).abs() < 0.25, "{x}, {y}");
    }

    #[test]
    fn zooming_is_eased_and_keeps_the_pointed_at_spot_still() {
        let mut camera = Camera::new(12.3, 45.6, 2);
        let spot = |camera: &Camera| camera.view(800, 600).world_at(100.0, 500.0);
        let before = spot(&camera);

        camera.zoom_at(3, 100.0, 500.0, 800, 600);

        assert!(camera.update((0.0, 0.0), 1.0 / 60.0));

        let part = camera.view(800, 600).zoom;

        assert!(part > 2.0 && part < 5.0, "{part}");
        assert!((before.0 - spot(&camera).0).abs() <= 0.75);

        settle(&mut camera);

        let after = spot(&camera);

        assert!((camera.view(800, 600).zoom - 5.0).abs() < 1e-12);
        assert!(
            (before.0 - after.0).abs() <= 0.5 && (before.1 - after.1).abs() <= 0.5,
            "{before:?} {after:?}"
        );
    }

    #[test]
    fn a_drag_and_the_keys_are_eased_to_a_stop() {
        let mut camera = Camera::new(0.0, 0.0, 2);

        camera.drag(-100.0, 0.0);
        camera.update((0.0, 0.0), 1.0 / 60.0);

        let (x, _) = camera.view(800, 600).world_at(400.0, 300.0);

        assert!(x > 1.0 && x < 49.0, "{x}");

        settle(&mut camera);
        assert!((camera.heading().0 - 50.0).abs() < 1e-9);

        for _ in 0..30 {
            camera.update((1.0, 0.0), 1.0 / 60.0);
        }

        // Let go, it carries on a little way.
        let at = camera.heading().0;

        settle(&mut camera);
        assert!(camera.heading().0 > at + 10.0);
    }

    #[test]
    fn zoom_stays_within_its_limits() {
        assert_eq!(Camera::new(0.0, 0.0, 0).zoom(), MIN_ZOOM);
        assert_eq!(Camera::new(0.0, 0.0, 99).zoom(), MAX_ZOOM);
    }
}
