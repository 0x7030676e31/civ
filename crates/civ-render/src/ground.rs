//! Chunks of ground, made on other threads as the view calls for them.

use std::{
    cell::RefCell,
    collections::{BTreeMap, BTreeSet},
    sync::{Arc, mpsc},
};

use civ_content::season::Season;
use civ_world::{
    chunk::{CHUNK_PX, Chunk, generate_chunk},
    generator::WorldGen,
    land::MAX_LIFT,
    vegetation::Clearing,
};

use crate::{PLAIN, Quad, TextureKey, camera::View, rise, rise::Rise};

/// How far beyond a view a chunk can stand and still show in it: trees reach up from below and beside, and
/// raised ground and what grows on it is drawn higher than it lies.
const REACH_ASIDE: i64 = 24;
const REACH_BELOW: i64 = MAX_LIFT + 40;

/// The view and a chunk's width all round it: what is made ahead, so that it is there before it is looked at.
fn about(view: &View) -> View {
    let margin = CHUNK_PX as u32;

    View {
        left: view.left - CHUNK_PX,
        top: view.top - CHUNK_PX,
        scene: (view.scene.0 + 2 * margin, view.scene.1 + 2 * margin),
        ..*view
    }
}

/// Workers left free of making ahead, for what comes into view meanwhile.
const SPARE: usize = 2;

/// Chunks kept in memory, and on the graphics card.
pub const KEPT: usize = 64;

/// The chunks a view touches, nearest its middle first.
pub fn chunks_in(view: &View) -> Vec<(i64, i64)> {
    let (right, bottom) = (
        view.left + i64::from(view.scene.0) - 1,
        view.top + i64::from(view.scene.1) - 1,
    );
    let middle = (i64::midpoint(view.left, right), i64::midpoint(view.top, bottom));
    let columns = (view.left - REACH_ASIDE).div_euclid(CHUNK_PX)..=(right + REACH_ASIDE).div_euclid(CHUNK_PX);
    let mut wanted: Vec<(i64, i64)> = (view.top.div_euclid(CHUNK_PX)
        ..=(bottom + REACH_BELOW).div_euclid(CHUNK_PX))
        .flat_map(|cy| columns.clone().map(move |cx| (cx, cy)))
        .collect();

    wanted.sort_by_key(|&chunk| distance(chunk, middle));

    wanted
}

/// Squared distance from the middle of a chunk to a point, in pixels.
fn distance((cx, cy): (i64, i64), (x, y): (i64, i64)) -> i64 {
    let dx = cx * CHUNK_PX + CHUNK_PX / 2 - x;
    let dy = cy * CHUNK_PX + CHUNK_PX / 2 - y;

    dx * dx + dy * dy
}

/// Makes one chunk, keeping this thread's world generator between calls.
pub fn make_chunk(seed: &str, cx: i64, cy: i64, season: Season, clearings: &[Clearing]) -> Chunk {
    thread_local! {
        static WORLD: RefCell<Option<(String, WorldGen)>> = const { RefCell::new(None) };
    }

    WORLD.with_borrow_mut(|held| {
        if held.as_ref().is_none_or(|(known, _)| known != seed) {
            *held = None;
        }

        let (_, world) = held.get_or_insert_with(|| (seed.to_owned(), WorldGen::new(seed)));

        generate_chunk(world, cx, cy, season, clearings)
    })
}

/// A chunk made ready for drawing.
#[derive(Debug, Clone)]
pub struct Land {
    pub chunk: Arc<Chunk>,
    rise: Arc<Rise>,
    epoch: u64,
}

impl Land {
    /// `epoch` names the seed and season the chunk belongs to.
    pub fn new(chunk: Chunk, epoch: u64) -> Self {
        let rise = Arc::new(rise::cut(&chunk));

        Self {
            chunk: Arc::new(chunk),
            rise,
            epoch,
        }
    }

    /// The pictures this land is drawn from, other than sprites: the name, size and pixels of each.
    pub fn pictures(&self) -> impl Iterator<Item = (TextureKey, (u32, u32), &[u8])> {
        let (epoch, cx, cy) = (self.epoch, self.chunk.cx, self.chunk.cy);
        let side = CHUNK_PX as u32;
        let ground = (
            TextureKey::Ground { epoch, cx, cy },
            (side, side),
            self.chunk.rgba.as_slice(),
        );
        let rise = (!self.rise.slices.is_empty()).then(|| {
            (
                TextureKey::Rise { epoch, cx, cy },
                self.rise.size(),
                self.rise.rgba.as_slice(),
            )
        });

        std::iter::once(ground).chain(rise)
    }

    /// How the flat ground is drawn.
    pub fn quad(&self) -> Quad {
        Quad {
            texture: TextureKey::Ground {
                epoch: self.epoch,
                cx: self.chunk.cx,
                cy: self.chunk.cy,
            },
            source: (0, 0),
            x: self.chunk.cx * CHUNK_PX,
            y: self.chunk.cy * CHUNK_PX,
            width: CHUNK_PX as u32,
            height: CHUNK_PX as u32,
            flip: false,
            lean: 0.0,
            tint: PLAIN,
            outline: false,
        }
    }

    /// The slices of raised ground, each with the row of the world it stands on.
    pub(crate) fn slices(&self) -> impl Iterator<Item = (i64, Quad)> {
        let texture = TextureKey::Rise {
            epoch: self.epoch,
            cx: self.chunk.cx,
            cy: self.chunk.cy,
        };

        self.rise.slices.iter().map(move |slice| {
            let quad = Quad {
                texture,
                source: (0, slice.source),
                x: slice.x,
                y: slice.y,
                width: slice.width,
                height: slice.height,
                flip: false,
                lean: 0.0,
                tint: PLAIN,
                outline: false,
            };

            (slice.depth, quad)
        })
    }
}

/// The ground of one seed in one season.
#[derive(Debug)]
pub struct Ground {
    seed: String,
    season: Season,
    /// Ground that was never overgrown, such as the camp's meadow.
    clearings: Vec<Clearing>,
    /// Counts changes of seed or season, so that late answers to old questions are known.
    epoch: u64,
    ready: BTreeMap<(i64, i64), Land>,
    pending: BTreeSet<(i64, i64)>,
    sender: mpsc::Sender<Land>,
    receiver: mpsc::Receiver<Land>,
}

impl Ground {
    pub fn new(seed: &str, season: Season) -> Self {
        let (sender, receiver) = mpsc::channel();

        Self {
            seed: seed.to_owned(),
            season,
            clearings: Vec::new(),
            epoch: 0,
            ready: BTreeMap::new(),
            pending: BTreeSet::new(),
            sender,
            receiver,
        }
    }

    /// Starts over for another seed, season or clearing.
    pub fn change(&mut self, seed: &str, season: Season, clearings: &[Clearing]) {
        if seed == self.seed && season == self.season && clearings == self.clearings {
            return;
        }

        self.clearings = clearings.to_vec();
        seed.clone_into(&mut self.seed);
        self.season = season;
        self.epoch += 1;
        self.ready.clear();
        self.pending.clear();
    }

    /// Takes in what has been made and asks for what the view lacks, then for what lies just outside it.
    /// Returns whether any of the view is still to come. `wake` is called from a worker thread whenever a
    /// chunk is ready.
    pub fn update(&mut self, view: &View, wake: &(impl Fn() + Clone + Send + 'static)) -> bool {
        while let Ok(land) = self.receiver.try_recv() {
            if land.epoch == self.epoch {
                let place = (land.chunk.cx, land.chunk.cy);

                self.pending.remove(&place);
                self.ready.insert(place, land);
            }
        }

        let wanted = chunks_in(view);
        let workers = rayon::current_num_threads();
        let missing = self.to_make(&wanted, workers);
        // What lies just outside waits for the view to be seen to, and never takes every worker.
        let ahead = if missing.is_empty() {
            self.to_make(&chunks_in(&about(view)), workers.saturating_sub(SPARE).max(1))
        } else {
            Vec::new()
        };

        for (cx, cy) in missing.into_iter().chain(ahead) {
            let (sender, wake, seed) = (self.sender.clone(), wake.clone(), self.seed.clone());
            let (epoch, season) = (self.epoch, self.season);
            let clearings = self.clearings.clone();

            self.pending.insert((cx, cy));

            rayon::spawn(move || {
                // Nobody is left to tell if the game has closed.
                let chunk = make_chunk(&seed, cx, cy, season, &clearings);

                if sender.send(Land::new(chunk, epoch)).is_ok() {
                    wake();
                }
            });
        }

        self.forget_far(view);

        wanted.iter().any(|chunk| !self.ready.contains_key(chunk))
    }

    /// Those of the chunks that are neither made nor being made, as many as there is room to start with no
    /// more than `most` under way.
    fn to_make(&self, chunks: &[(i64, i64)], most: usize) -> Vec<(i64, i64)> {
        chunks
            .iter()
            .copied()
            .filter(|chunk| !self.ready.contains_key(chunk) && !self.pending.contains(chunk))
            .take(most.saturating_sub(self.pending.len()))
            .collect()
    }

    fn forget_far(&mut self, view: &View) {
        let middle = (
            view.left + i64::from(view.scene.0) / 2,
            view.top + i64::from(view.scene.1) / 2,
        );
        let keep = KEPT.max(chunks_in(&about(view)).len());

        while self.ready.len() > keep {
            let farthest = self
                .ready
                .keys()
                .copied()
                .max_by_key(|&chunk| distance(chunk, middle));
            let Some(chunk) = farthest else { return };

            self.ready.remove(&chunk);
        }
    }

    /// The chunks of the view that are ready.
    pub fn visible(&self, view: &View) -> Vec<Land> {
        chunks_in(view)
            .into_iter()
            .filter_map(|place| self.ready.get(&place).cloned())
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, Instant};

    use super::*;
    use crate::camera::Camera;

    #[test]
    fn what_lies_just_outside_the_view_is_made_before_it_is_looked_at() {
        let mut ground = Ground::new("civ", Season::Summer);
        let view = Camera::new(0.0, 0.0, 3).view(640, 360);
        let started = Instant::now();
        let around = chunks_in(&about(&view));

        assert!(around.len() > chunks_in(&view).len());

        while !around.iter().all(|chunk| ground.ready.contains_key(chunk)) {
            ground.update(&view, &|| {});
            assert!(started.elapsed() < Duration::from_secs(60), "never made");
            std::thread::sleep(Duration::from_millis(5));
        }

        // Moving a chunk over finds it all there.
        let moved = Camera::new(CHUNK_PX as f64, 0.0, 3).view(640, 360);

        assert!(!ground.update(&moved, &|| {}));
    }
}
