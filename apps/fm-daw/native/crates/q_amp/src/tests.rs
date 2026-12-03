// The f64 build's unit tests (lib.rs includes them in `double`).

fn part(kind: f64, n: [f64; 4], v0: f64, v1: f64, flag: f64) -> [f64; PART] { [kind, n[0], n[1], n[2], n[3], v0, v1, 0.0, 0.0, 0.0, 0.0, flag] }

#[test]
fn a_divider_halves_and_a_bad_netlist_is_refused() {
    // in -R- out -R- gnd
    let mut d = vec![2.0, 0.0, 1.0, 2.0];
    d.extend(part(0.0, [0.0, 1.0, 0.0, 0.0], 1e3, 0.0, 0.0));
    d.extend(part(0.0, [1.0, -1.0, 0.0, 0.0], 1e3, 0.0, 0.0));
    let mut c = Circuit::new(&d, 48000.0).unwrap();
    c.settle(0.0).unwrap();
    assert!((c.step(1.0) - 0.5).abs() < 1e-9);
    d[5] = 9.0; // a node that doesn't exist
    assert!(Circuit::new(&d, 48000.0).is_none());
    assert!(Circuit::new(&d[..7], 48000.0).is_none());
}

#[test]
fn a_capped_clipper_stays_under_its_cap_and_near_the_full_solve() {
    // in -1k- out, two diodes and 10 nF from out to ground, driven hard: 2 V at 220 Hz.
    let mut d = vec![2.0, 0.0, 1.0, 4.0];
    d.extend(part(0.0, [0.0, 1.0, 0.0, 0.0], 1e3, 0.0, 0.0));
    d.extend(part(3.0, [1.0, -1.0, 0.0, 0.0], 2.52e-9, 1.752, 0.0));
    d.extend(part(3.0, [-1.0, 1.0, 0.0, 0.0], 2.52e-9, 1.752, 0.0));
    d.extend(part(1.0, [1.0, -1.0, 0.0, 0.0], 1e-8, 0.0, 0.0));
    let sr = 48000.0;
    let (mut full, mut capped) = (Circuit::new(&d, sr).unwrap(), Circuit::new(&d, sr).unwrap());
    full.settle(0.0).unwrap(); capped.settle(0.0).unwrap();
    capped.max_iterations = 3;
    let (mut worst, mut most) = (0.0f64, 0u64);
    for i in 0..4800 {
        let vin = 2.0 * (2.0 * PI * 220.0 * i as f64 / sr).sin();
        let before = capped.iterations;
        let (a, b) = (full.step(vin), capped.step(vin));
        most = most.max(capped.iterations - before);
        worst = worst.max((a - b).abs());
    }
    assert_eq!(full.misses, 0);
    assert!(capped.misses > 0, "the cap never bit");
    assert!(most <= 3);
    assert!(worst < 0.05, "capped output {worst} V off");
}

#[test]
fn the_tube_tables_match_libm() {
    let t = tables();
    let rel = |a: f64, b: f64| ((a - b) / b).abs();
    // Across where the tubes play: u (plate) about -40..40, Cg·vgk -14..40.
    for i in 0..=8000 {
        let x = -40.0 + i as f64 * 0.01;
        let (l, sg) = softplus(t, x);
        assert!(rel(l, x.exp().ln_1p()) < 1e-7, "softplus({x})");
        assert!((sg - 1.0 / (1.0 + (-x).exp())).abs() < 1e-7, "sigmoid({x})");
    }
    // Plate E1 and the grid's softplus/Cg run from nearly nothing to tens of volts.
    for i in 0..=4000 {
        let x = 10f64.powf(-30.0 + i as f64 * 0.01);
        assert!(rel(t.plate.at(x), x.powf(EX)) < 1e-9, "x^1.4 at {x}");
        assert!(rel(t.grid.at(x), x.powf(XI - 1.0)) < 1e-9, "x^0.354 at {x}");
    }
    assert_eq!(t.plate.at(1e-310), 0.0);
}
