//! Raised ground, cut out of a chunk so that mountains hide whatever walks or grows behind them. Ground drawn
//! higher than it lies is sliced by the row of the world it shows; each slice stands among the sprites at the
//! front of its rows.

use std::collections::BTreeMap;

use civ_world::chunk::{CHUNK_PX, Chunk};

/// Rows of the world in one slice.
const BAND: i64 = 32;
/// Ground raised less than this hides nothing worth cutting out.
const BARELY_RAISED: u8 = 4;

/// What is gathered for a band: the box round its pixels (left, top, right, bottom) and the pixels.
type Band = ([i64; 4], Vec<(i64, i64)>);

/// One slice.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Slice {
    /// The row of the world it stands on.
    pub(crate) depth: i64,
    /// Its top left corner on screen, in world pixels.
    pub(crate) x: i64,
    pub(crate) y: i64,
    pub(crate) width: u32,
    pub(crate) height: u32,
    /// The row of the picture it starts on.
    pub(crate) source: u32,
}

/// The slices of a chunk, stacked in one picture as wide as the chunk.
#[derive(Debug, Default)]
pub(crate) struct Rise {
    pub(crate) rgba: Vec<u8>,
    pub(crate) slices: Vec<Slice>,
}

impl Rise {
    /// The size of its picture.
    pub(crate) fn size(&self) -> (u32, u32) {
        (
            CHUNK_PX as u32,
            (self.rgba.len() / (CHUNK_PX as usize * 4)) as u32,
        )
    }
}

pub(crate) fn cut(chunk: &Chunk) -> Rise {
    let origin = (chunk.cx * CHUNK_PX, chunk.cy * CHUNK_PX);
    let mut bands: BTreeMap<i64, Band> = BTreeMap::new();

    for (index, &lift) in chunk.lift.iter().enumerate() {
        if lift <= BARELY_RAISED {
            continue;
        }

        let (x, y) = (index as i64 % CHUNK_PX, index as i64 / CHUNK_PX);
        let band = (origin.1 + y + i64::from(lift)).div_euclid(BAND);
        let (bounds, pixels) = bands.entry(band).or_insert(([x, y, x, y], Vec::new()));

        *bounds = [
            bounds[0].min(x),
            bounds[1].min(y),
            bounds[2].max(x),
            bounds[3].max(y),
        ];
        pixels.push((x, y));
    }

    let mut rise = Rise::default();
    let stride = CHUNK_PX as usize * 4;

    for (band, ([left, top, right, bottom], pixels)) in bands {
        let source = rise.rgba.len() / stride;
        let height = (bottom - top + 1) as usize;

        rise.rgba.resize(rise.rgba.len() + height * stride, 0);

        for (x, y) in pixels {
            let from = (y * CHUNK_PX + x) as usize * 4;
            let to = (source + (y - top) as usize) * stride + (x - left) as usize * 4;

            rise.rgba[to..to + 4].copy_from_slice(&chunk.rgba[from..from + 4]);
        }

        rise.slices.push(Slice {
            depth: band * BAND - 1,
            x: origin.0 + left,
            y: origin.1 + top,
            width: (right - left + 1) as u32,
            height: height as u32,
            source: source as u32,
        });
    }

    rise
}

#[cfg(test)]
mod tests {
    use civ_content::season::Season;

    use super::*;

    /// Flat ground, with some pixels raised: (x, y, lift).
    fn chunk(raised: &[(i64, i64, u8)]) -> Chunk {
        let pixels = (CHUNK_PX * CHUNK_PX) as usize;
        let mut chunk = Chunk {
            cx: 1,
            cy: 0,
            season: Season::Summer,
            rgba: (0..pixels * 4).map(|byte| (byte % 251) as u8).collect(),
            rift: vec![0; pixels],
            lift: vec![0; pixels],
            plants: Vec::new(),
            glints: Vec::new(),
        };

        for &(x, y, lift) in raised {
            chunk.lift[(y * CHUNK_PX + x) as usize] = lift;
        }

        chunk
    }

    #[test]
    fn raised_ground_is_sliced_by_the_row_of_the_world_it_shows() {
        // The first two show rows 50 and 55, the third row 70; the last is barely raised.
        let chunk = chunk(&[(5, 40, 10), (7, 35, 20), (9, 40, 30), (11, 40, BARELY_RAISED)]);
        let rise = cut(&chunk);

        assert_eq!(rise.slices.len(), 2);

        let first = rise.slices[0];

        assert_eq!(
            (first.x, first.y, first.width, first.height),
            (CHUNK_PX + 5, 35, 3, 6)
        );
        // A thing stands behind a slice if its row is above the slice's rows.
        assert_eq!((first.depth, rise.slices[1].depth), (BAND - 1, 2 * BAND - 1));

        // The pixel at (5, 40) of the chunk is in the slice's last row, first column.
        let in_picture = ((first.source + 5) * CHUNK_PX as u32) as usize * 4;
        let in_chunk = (40 * CHUNK_PX + 5) as usize * 4;

        assert_eq!(
            rise.rgba[in_picture..in_picture + 4],
            chunk.rgba[in_chunk..in_chunk + 4]
        );
        // And the ground between the two raised pixels of that row is left clear.
        assert_eq!(rise.rgba[in_picture + 4 + 3], 0);
    }

    #[test]
    fn flat_land_has_no_slices() {
        assert_eq!(cut(&chunk(&[])).slices, []);
    }
}
