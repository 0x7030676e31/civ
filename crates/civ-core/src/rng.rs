//! Seeded randomness. Each system draws from its own stream, so a new draw in one never shifts another.

use crate::js;

/// Hashes a seed typed by a player into 32 bits.
pub fn hash_seed(text: &str) -> u32 {
    let length = text.encode_utf16().count() as u32;
    let mut first = 0xdead_beef_u32 ^ length;
    let mut second = 0x41c6_ce57_u32 ^ length;

    for code in text.encode_utf16() {
        first = (first ^ u32::from(code)).wrapping_mul(2654435761);
        second = (second ^ u32::from(code)).wrapping_mul(1597334677);
    }

    (first ^ (first >> 16)).wrapping_mul(2246822507) ^ (second ^ (second >> 13)).wrapping_mul(3266489909)
}

/// A hash of three whole numbers, for randomness that belongs to a place.
///
/// The mixing is done in floating point and then truncated, as the TypeScript did it. `c` is usually a seed:
/// pass the number JavaScript would have had, which after `^` is signed (see [`js::salted`]).
pub fn hash3(a: i64, b: i64, c: i64) -> u32 {
    let mixed = a as f64 * 374761393.0 + b as f64 * 668265263.0 + c as f64 * 2147483647.0;
    let mut hash = js::to_int32(mixed) as u32;

    hash = (hash ^ (hash >> 13)).wrapping_mul(1274126177);

    hash ^ (hash >> 16)
}

/// [`hash3`] spread over 0 to 1, 1 excluded.
pub fn hash01(a: i64, b: i64, c: i64) -> f64 {
    f64::from(hash3(a, b, c)) / 4_294_967_296.0
}

/// An sfc32 generator.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct Rng {
    a: u32,
    b: u32,
    c: u32,
    counter: u32,
}

impl Rng {
    pub fn new(seed: u32) -> Self {
        let mut rng = Self {
            a: seed,
            b: seed ^ 0x9e37_79b9,
            c: seed ^ 0x85eb_ca6b,
            counter: 1,
        };

        // Warmed up, so that similar seeds part ways.
        for _ in 0..12 {
            rng.next_f64();
        }

        rng
    }

    /// A number from 0 to 1, 1 excluded.
    pub fn next_f64(&mut self) -> f64 {
        let sum = self.a.wrapping_add(self.b);

        self.a = self.b ^ (self.b >> 9);
        self.b = self.c.wrapping_add(self.c << 3);
        self.c = self.c.rotate_left(21);
        self.counter = self.counter.wrapping_add(1);

        let result = sum.wrapping_add(self.counter);

        self.c = self.c.wrapping_add(result);

        f64::from(result) / 4_294_967_296.0
    }

    /// A whole number from `min` to `max`, both included.
    pub fn int(&mut self, min: i64, max: i64) -> i64 {
        min + (self.next_f64() * (max - min + 1) as f64).floor() as i64
    }

    pub fn range(&mut self, min: f64, max: f64) -> f64 {
        min + self.next_f64() * (max - min)
    }

    /// One of the items, or none if there are none.
    pub fn pick<'a, T>(&mut self, items: &'a [T]) -> Option<&'a T> {
        let index = (self.next_f64() * items.len() as f64).floor() as usize;

        items.get(index)
    }

    pub fn chance(&mut self, probability: f64) -> bool {
        self.next_f64() < probability
    }
}
