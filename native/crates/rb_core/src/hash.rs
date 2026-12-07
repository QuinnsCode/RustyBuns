//! FNV-1a (32-bit), the hash a Rust core and its TypeScript twin compare after every tick: the first tick where they
//! differ is where the two sims parted. Feed it whole words or single bytes, in the same order the TS side does.

pub const OFFSET: u32 = 0x811c_9dc5;
pub const PRIME: u32 = 0x0100_0193;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Fnv(pub u32);

impl Default for Fnv {
    fn default() -> Self {
        Fnv(OFFSET)
    }
}

impl Fnv {
    pub fn new() -> Self {
        Self::default()
    }

    /// One byte: textbook FNV-1a.
    #[inline]
    pub fn byte(&mut self, b: u8) {
        self.0 = (self.0 ^ b as u32).wrapping_mul(PRIME);
    }

    /// A `u32` as four bytes, low byte first.
    #[inline]
    pub fn bytes(&mut self, mut v: u32) {
        for _ in 0..4 {
            self.byte(v as u8);
            v >>= 8;
        }
    }

    /// A whole `u32` in one step (faster, not textbook): what a sim that hashes every f64 uses.
    #[inline]
    pub fn word(&mut self, w: u32) {
        self.0 = (self.0 ^ w).wrapping_mul(PRIME);
    }

    /// An f64's bits as two words, low first. Every NaN hashes as the one quiet NaN, as JS sees only one.
    #[inline]
    pub fn f64(&mut self, x: f64) {
        if x.is_nan() {
            self.word(0);
            self.word(0x7ff8_0000);
            return;
        }
        let b = x.to_bits();
        self.word(b as u32);
        self.word((b >> 32) as u32);
    }
}

#[cfg(test)]
mod tests {
    use super::Fnv;
    // The published FNV-1a 32-bit test vector: "a" hashes to 0xe40c292c.
    #[test]
    fn textbook_vector() {
        let mut h = Fnv::new();
        h.byte(b'a');
        assert_eq!(h.0, 0xe40c_292c);
    }
}
