//! Places on the grid, in tiles.

#[derive(
    Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Default, serde::Serialize, serde::Deserialize,
)]
pub struct Tile {
    pub x: i64,
    pub y: i64,
}

impl Tile {
    pub const fn new(x: i64, y: i64) -> Self {
        Self { x, y }
    }

    #[must_use]
    pub const fn moved(self, dx: i64, dy: i64) -> Self {
        Self::new(self.x + dx, self.y + dy)
    }
}

/// A rectangle of tiles.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct Area {
    pub x: i64,
    pub y: i64,
    pub width: i64,
    pub height: i64,
}

impl Area {
    pub const fn one(tile: Tile) -> Self {
        Self {
            x: tile.x,
            y: tile.y,
            width: 1,
            height: 1,
        }
    }

    pub fn tiles(self) -> impl Iterator<Item = Tile> {
        (0..self.height)
            .flat_map(move |dy| (0..self.width).map(move |dx| Tile::new(self.x + dx, self.y + dy)))
    }

    pub fn holds(self, tile: Tile) -> bool {
        (self.x..self.x + self.width).contains(&tile.x) && (self.y..self.y + self.height).contains(&tile.y)
    }

    /// The open distance to another area, in tiles.
    pub fn gap(self, other: Self) -> f64 {
        let across = (self.x - (other.x + other.width))
            .max(other.x - (self.x + self.width))
            .max(0);
        let down = (self.y - (other.y + other.height))
            .max(other.y - (self.y + self.height))
            .max(0);

        libm::hypot(across as f64, down as f64)
    }
}
