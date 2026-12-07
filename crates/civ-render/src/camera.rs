//! Where the picture looks. Positions are in art pixels, sizes of the window in screen pixels.

pub const MIN_ZOOM: u32 = 1;
pub const MAX_ZOOM: u32 = 8;

/// The middle of the view, and how many screen pixels show one art pixel.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Camera {
    pub x: f64,
    pub y: f64,
    zoom: u32,
}

/// One frame's worth of looking: which art pixels to draw and where they land on screen.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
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
    pub zoom: u32,
}

impl View {
    /// The art pixel position shown at a screen pixel.
    pub fn world_at(&self, x: f64, y: f64) -> (f64, f64) {
        let zoom = f64::from(self.zoom);

        (
            self.left as f64 + (x + f64::from(self.shift.0)) / zoom,
            self.top as f64 + (y + f64::from(self.shift.1)) / zoom,
        )
    }
}

/// The first art pixel of an axis, and the screen pixels of it that fall outside the window.
fn axis(middle: f64, size: u32, zoom: u32) -> (i64, u32) {
    let exact = middle - f64::from(size) / f64::from(2 * zoom);
    let first = exact.floor();
    let shift = ((exact - first) * f64::from(zoom)).round() as u32;

    if shift == zoom {
        (first as i64 + 1, 0)
    } else {
        (first as i64, shift)
    }
}

impl Camera {
    pub fn new(x: f64, y: f64, zoom: u32) -> Self {
        Self {
            x,
            y,
            zoom: zoom.clamp(MIN_ZOOM, MAX_ZOOM),
        }
    }

    pub fn zoom(&self) -> u32 {
        self.zoom
    }

    pub fn view(&self, width: u32, height: u32) -> View {
        let (left, shift_x) = axis(self.x, width, self.zoom);
        let (top, shift_y) = axis(self.y, height, self.zoom);

        View {
            left,
            top,
            shift: (shift_x, shift_y),
            scene: (width.div_ceil(self.zoom) + 1, height.div_ceil(self.zoom) + 1),
            size: (width, height),
            zoom: self.zoom,
        }
    }

    /// Moves the view by a distance on screen: dragging the ground to the right looks to the left.
    pub fn drag(&mut self, dx: f64, dy: f64) {
        self.x -= dx / f64::from(self.zoom);
        self.y -= dy / f64::from(self.zoom);
    }

    /// Changes zoom, keeping whatever is under a screen pixel under it.
    pub fn zoom_at(&mut self, zoom: u32, x: f64, y: f64, width: u32, height: u32) {
        let (before_x, before_y) = self.view(width, height).world_at(x, y);

        self.zoom = zoom.clamp(MIN_ZOOM, MAX_ZOOM);

        let (after_x, after_y) = self.view(width, height).world_at(x, y);

        self.x += before_x - after_x;
        self.y += before_y - after_y;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_whole_window_is_covered_wherever_the_camera_stands() {
        for zoom in MIN_ZOOM..=MAX_ZOOM {
            for step in 0..40 {
                let camera = Camera::new(f64::from(step) * 0.173 - 3.0, f64::from(step) * -0.31, zoom);
                let view = camera.view(641, 359);

                assert!(view.shift.0 < zoom && view.shift.1 < zoom);
                // The last screen pixel still falls inside the scene.
                assert!((view.size.0 - 1 + view.shift.0) / zoom < view.scene.0);
                assert!((view.size.1 - 1 + view.shift.1) / zoom < view.scene.1);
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
    fn zooming_keeps_the_pointed_at_spot_still() {
        let mut camera = Camera::new(12.3, 45.6, 2);
        let before = camera.view(800, 600).world_at(100.0, 500.0);

        camera.zoom_at(5, 100.0, 500.0, 800, 600);

        let after = camera.view(800, 600).world_at(100.0, 500.0);

        assert!(
            (before.0 - after.0).abs() <= 0.5 && (before.1 - after.1).abs() <= 0.5,
            "{before:?} {after:?}"
        );
    }

    #[test]
    fn zoom_stays_within_its_limits() {
        assert_eq!(Camera::new(0.0, 0.0, 0).zoom(), MIN_ZOOM);
        assert_eq!(Camera::new(0.0, 0.0, 99).zoom(), MAX_ZOOM);
    }
}
