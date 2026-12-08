//! The ways a thing on the grid can face.

/// Which side of a building the way in is on, or which way somebody is walking. South is towards the viewer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
pub enum Facing {
    South,
    North,
    West,
    East,
}

impl Facing {
    pub const ALL: [Self; 4] = [Self::South, Self::North, Self::West, Self::East];
}
