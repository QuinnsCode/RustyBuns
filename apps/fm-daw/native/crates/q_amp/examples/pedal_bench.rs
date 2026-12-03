//! Times the circuit solver per sample on this machine, for `scripts/pedal-bench.ts` (#4938, #5109, #5150).
//!
//!   pedal_bench <sample-rate> <input.f64> <cap> <name>=<netlist.f64> ...
//!
//! Both files are little-endian f64: the input in volts, and a netlist from `encodeNetlist`.
//! One tab-separated line per pedal: name, unknowns, nonlinear ports, ns per sample (best of
//! three runs), ns per sample in the slowest 1 ms block, Newton iterations per sample (mean, max), misses,
//! then the same pedal with Newton capped at `cap` iterations per sample: ns per sample, slowest 1 ms block,
//! mean iterations, capped samples, and how far its output is from the uncapped one (RMS error in dB below
//! the signal's RMS, and the largest error in mV),
//! then the f32 build uncapped: ns per sample, slowest 1 ms block, mean iterations, misses, and how far its
//! output is from the f64 one (the same two measures, each output about its own mean, as the rig hears it).
use std::time::Instant;

fn read(path: &str) -> Vec<f64> {
    let b = std::fs::read(path).unwrap_or_else(|e| panic!("{path}: {e}"));
    b.chunks_exact(8).map(|c| f64::from_le_bytes(c.try_into().unwrap())).collect()
}

/// What the bench needs from either build of the solver.
trait Solver: Sized {
    fn build(desc: &[f64], sr: f64) -> Option<Self>;
    fn cap(&mut self, n: u64);
    fn step(&mut self, v: f64) -> f64;
    fn counts(&self) -> (u64, u64);
    fn shape(&self) -> (usize, usize);
}

macro_rules! solver {
    ($m:ident, $t:ty) => {
        impl Solver for q_amp::$m::Circuit {
            fn build(desc: &[f64], sr: f64) -> Option<Self> {
                let mut c = Self::new(desc, sr as $t)?;
                c.settle(0.0)?;
                Some(c)
            }
            fn cap(&mut self, n: u64) { self.max_iterations = n; }
            fn step(&mut self, v: f64) -> f64 { q_amp::$m::Circuit::step(self, v as $t) as f64 }
            fn counts(&self) -> (u64, u64) { (self.iterations, self.misses) }
            fn shape(&self) -> (usize, usize) { q_amp::$m::Circuit::shape(self) }
        }
    };
}
solver!(double, f64);
solver!(single, f32);

struct Run { ns: f64, worst_block: f64, mean_it: f64, max_it: u64, misses: u64, shape: (usize, usize), out: Vec<f64> }

/// Best of three runs over the input, Newton capped at `cap` iterations per sample.
fn run<C: Solver>(name: &str, desc: &[f64], sr: f64, input: &[f64], cap: u64) -> Run {
    let block = (sr / 1000.0) as usize;
    let mut r = Run { ns: f64::INFINITY, worst_block: 0.0, mean_it: 0.0, max_it: 0, misses: 0, shape: (0, 0), out: Vec::new() };
    for _ in 0..3 {
        let mut c = C::build(desc, sr).unwrap_or_else(|| panic!("{name}: the netlist doesn't compile"));
        c.cap(cap);
        r.shape = c.shape();
        let (it0, miss0) = c.counts();
        let mut out = vec![0.0; input.len()];
        let (mut most, mut slowest) = (0u64, 0.0f64);
        let t0 = Instant::now();
        for (chunk, o) in input.chunks(block).zip(out.chunks_mut(block)) {
            let b0 = Instant::now();
            for (&v, y) in chunk.iter().zip(o.iter_mut()) {
                let before = c.counts().0;
                *y = c.step(v);
                most = most.max(c.counts().0 - before);
            }
            slowest = slowest.max(b0.elapsed().as_nanos() as f64 / chunk.len() as f64);
        }
        let ns = t0.elapsed().as_nanos() as f64 / input.len() as f64;
        r.out = std::hint::black_box(out);
        r.ns = r.ns.min(ns);
        r.worst_block = r.worst_block.max(slowest);
        let (it, miss) = c.counts();
        r.mean_it = (it - it0) as f64 / input.len() as f64;
        r.max_it = most;
        r.misses = miss - miss0;
    }
    r
}

fn mean(y: &[f64]) -> f64 { y.iter().sum::<f64>() / y.len() as f64 }

/// How far `b` is from `a`: RMS error in dB below `a`'s RMS about its mean, and the largest error in mV.
/// `own_mean` measures each about its own mean (a constant offset left out).
fn error(a: &[f64], b: &[f64], own_mean: bool) -> (f64, f64) {
    let (ma, mb) = (mean(a), mean(b));
    let rms = (a.iter().map(|y| (y - ma) * (y - ma)).sum::<f64>() / a.len() as f64).sqrt();
    let shift = if own_mean { mb - ma } else { 0.0 };
    let err: Vec<f64> = a.iter().zip(b).map(|(x, y)| y - shift - x).collect();
    let err_rms = (err.iter().map(|e| e * e).sum::<f64>() / err.len() as f64).sqrt();
    let peak = err.iter().fold(0.0f64, |m, e| m.max(e.abs()));
    (if err_rms == 0.0 { f64::NEG_INFINITY } else { 20.0 * (err_rms / rms).log10() }, peak * 1e3)
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let sr: f64 = args[0].parse().expect("sample rate");
    let input = read(&args[1]);
    let cap: u64 = args[2].parse().expect("cap");
    for spec in &args[3..] {
        let (name, path) = spec.split_once('=').expect("name=netlist.f64");
        let desc = read(path);
        let full = run::<q_amp::double::Circuit>(name, &desc, sr, &input, 50);
        let capped = run::<q_amp::double::Circuit>(name, &desc, sr, &input, cap);
        let narrow = run::<q_amp::single::Circuit>(name, &desc, sr, &input, 50);
        // The output's DC (the bias) is the same in both f64 runs, so the capped error is measured as it is.
        let (db, peak) = error(&full.out, &capped.out, false);
        let (db32, peak32) = error(&full.out, &narrow.out, true);
        println!(
            "{name}\t{}\t{}\t{:.1}\t{:.1}\t{:.2}\t{}\t{}\t{:.1}\t{:.1}\t{:.2}\t{}\t{db:.0}\t{peak:.2}\t{:.1}\t{:.1}\t{:.2}\t{}\t{db32:.0}\t{peak32:.4}",
            full.shape.0, full.shape.1, full.ns, full.worst_block, full.mean_it, full.max_it, full.misses,
            capped.ns, capped.worst_block, capped.mean_it, capped.misses,
            narrow.ns, narrow.worst_block, narrow.mean_it, narrow.misses,
        );
    }
}
