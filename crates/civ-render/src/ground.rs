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
};

use crate::{Quad, TextureKey, camera::View};

/// Chunks kept in memory, and on the graphics card.
pub const KEPT: usize = 64;

/// The chunks a view touches, nearest its middle first.
pub fn chunks_in(view: &View) -> Vec<(i64, i64)> {
    let (right, bottom) = (
        view.left + i64::from(view.scene.0) - 1,
        view.top + i64::from(view.scene.1) - 1,
    );
    let middle = (i64::midpoint(view.left, right), i64::midpoint(view.top, bottom));
    let mut wanted: Vec<(i64, i64)> = (view.top.div_euclid(CHUNK_PX)..=bottom.div_euclid(CHUNK_PX))
        .flat_map(|cy| (view.left.div_euclid(CHUNK_PX)..=right.div_euclid(CHUNK_PX)).map(move |cx| (cx, cy)))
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
pub fn make_chunk(seed: &str, cx: i64, cy: i64, season: Season) -> Chunk {
    thread_local! {
        static WORLD: RefCell<Option<(String, WorldGen)>> = const { RefCell::new(None) };
    }

    WORLD.with_borrow_mut(|held| {
        if held.as_ref().is_none_or(|(known, _)| known != seed) {
            *held = None;
        }

        let (_, world) = held.get_or_insert_with(|| (seed.to_owned(), WorldGen::new(seed)));

        generate_chunk(world, cx, cy, season, &[])
    })
}

/// The ground of one seed in one season.
#[derive(Debug)]
pub struct Ground {
    seed: String,
    season: Season,
    /// Counts changes of seed or season, so that late answers to old questions are known.
    epoch: u64,
    ready: BTreeMap<(i64, i64), Arc<Chunk>>,
    pending: BTreeSet<(i64, i64)>,
    sender: mpsc::Sender<(u64, Chunk)>,
    receiver: mpsc::Receiver<(u64, Chunk)>,
}

impl Ground {
    pub fn new(seed: &str, season: Season) -> Self {
        let (sender, receiver) = mpsc::channel();

        Self {
            seed: seed.to_owned(),
            season,
            epoch: 0,
            ready: BTreeMap::new(),
            pending: BTreeSet::new(),
            sender,
            receiver,
        }
    }

    /// Starts over for another seed or season.
    pub fn change(&mut self, seed: &str, season: Season) {
        if seed == self.seed && season == self.season {
            return;
        }

        seed.clone_into(&mut self.seed);
        self.season = season;
        self.epoch += 1;
        self.ready.clear();
        self.pending.clear();
    }

    /// Takes in what has been made and asks for what the view lacks. Returns whether any is still to come.
    /// `wake` is called from a worker thread whenever a chunk is ready.
    pub fn update(&mut self, view: &View, wake: &(impl Fn() + Clone + Send + 'static)) -> bool {
        while let Ok((epoch, chunk)) = self.receiver.try_recv() {
            if epoch == self.epoch {
                self.pending.remove(&(chunk.cx, chunk.cy));
                self.ready.insert((chunk.cx, chunk.cy), Arc::new(chunk));
            }
        }

        let wanted = chunks_in(view);
        let room = rayon::current_num_threads().saturating_sub(self.pending.len());
        let missing: Vec<(i64, i64)> = wanted
            .iter()
            .copied()
            .filter(|chunk| !self.ready.contains_key(chunk) && !self.pending.contains(chunk))
            .take(room)
            .collect();

        for (cx, cy) in missing {
            let (sender, wake, seed) = (self.sender.clone(), wake.clone(), self.seed.clone());
            let (epoch, season) = (self.epoch, self.season);

            self.pending.insert((cx, cy));

            rayon::spawn(move || {
                // Nobody is left to tell if the game has closed.
                if sender.send((epoch, make_chunk(&seed, cx, cy, season))).is_ok() {
                    wake();
                }
            });
        }

        self.forget_far(view);

        wanted.iter().any(|chunk| !self.ready.contains_key(chunk))
    }

    fn forget_far(&mut self, view: &View) {
        let middle = (
            view.left + i64::from(view.scene.0) / 2,
            view.top + i64::from(view.scene.1) / 2,
        );
        let keep = KEPT.max(chunks_in(view).len());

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

    /// The chunks of the view that are ready, with the name each has in the renderer.
    pub fn visible(&self, view: &View) -> Vec<(TextureKey, Arc<Chunk>)> {
        chunks_in(view)
            .into_iter()
            .filter_map(|(cx, cy)| {
                let chunk = self.ready.get(&(cx, cy))?;

                Some((
                    TextureKey::Ground {
                        epoch: self.epoch,
                        cx,
                        cy,
                    },
                    Arc::clone(chunk),
                ))
            })
            .collect()
    }
}

/// How a chunk is drawn.
pub fn quad(key: TextureKey, chunk: &Chunk) -> Quad {
    Quad {
        texture: key,
        x: chunk.cx * CHUNK_PX,
        y: chunk.cy * CHUNK_PX,
        width: CHUNK_PX as u32,
        height: CHUNK_PX as u32,
        flip: false,
    }
}
