# Chips to model next

**The one thing to know:** about 40 real chips can still be bought for a few dollars and would each open new gear in Qollab Studio. The best next three are a bucket-brigade chorus pedal, a quad VCA module and an octave-down divider pedal. All three chips are cheap and in stock, and the sim can almost play them today.

Prices and stock were checked on 2026-12-16 from shop pages and price aggregators, not live. They are single-unit prices in the shop's own currency (€ and £ without VAT). "?" means the page showed no stock count. Check a price again before ordering a kit.

This list goes wider than the first one ([#7688](https://github.com/QuinnsCode/RustyBuns/issues/7688)). That list's chips are in the sim already. They are listed at the end, with what each one still needs to become a piece you can play.

## Build order

One chip piece each, end to end: a sim model, a tscircuit board, a pedal or a wall module, and a build sheet ([#8129](https://github.com/QuinnsCode/RustyBuns/pull/8129) is the pattern). The first three are [#8137](https://github.com/QuinnsCode/RustyBuns/issues/8137).

| # | Piece | Chip | Why it comes here |
|---|---|---|---|
| 1 | **Chorus and vibrato pedal**, 9 V | V3208D BBD, CD4046 clock | The chip, its clock and its compander are modelled already (gear's `Bbd`, the wall's Q Brigade). Only a pedal board is new. The V3207D would be the classic chorus chip, but it is scarce, so the in-stock V3208D goes first. |
| 2 | **Quad VCA module** (four VCAs, or a voltage-controlled mixer) | SSI2164 | Active, about £3.80, and the in-stock drop-in for the V2164. Its exponential gain law is one line in a block, as the THAT4301 is in `machines.ts`. It turns the wall's one VCA into four. |
| 3 | **Octave-down pedal** (square sub-octaves under the note) | CD4013 / CD4024 | Under a dollar. `Ripple` in `logic.ts` already divides a squared input. New work: a pedal board with a comparator on the input and a mix of the dry note and each octave down. |
| 4 | VCO module | AS3340 | The Eurorack VCO chip, in stock. The wall's Q Saw is the same core built from discrete parts, so the maths is already written. |
| 5 | 24 dB VCF module | AS3320 or SSI2144 | Four OTA stages on one chip. It runs in the solver, as Q Filter's two OTAs do. |
| 6 | Reverb pedal | FV-1 | The block is modelled (`DSP_CHIPS`). A pedal board with three pots and a program switch makes it playable. About $15. |
| 7 | Clock divider and random-loop sequencer | CD4040, 74HC595 | Logic chips for pennies. `Ripple` already models the divider, and a shift register is a short new class. |
| 8 | Ring modulator | AD633 | A precise four-quadrant multiplier in the solver. It costs about $20, so it goes after the cheap ones. |

## The catalog

**How hard to model:**
- **Easy:** the code that plays it exists or is a few lines.
- **Medium:** new parts or a new block, with a known equation.
- **Hard:** a program to run, or a chip with no clear equation.

### Delay and reverb

| Chip | What it is | Opens | Status, where, price | Datasheet | Model |
|---|---|---|---|---|---|
| V3102D | Two-phase clock driver for a BBD | One chip in place of the CD4046 + CD4013 + CD4049 clock in Q Brigade, so a smaller delay board | Active; stompboxparts $4.20, 1,427 in stock | Coolaudio (no link confirmed) | Easy: a clock at its oscillator's R and C, as `Clock` does. |
| SSI2100 | Modern bucket brigade | A BBD that is still made in quantity, for chorus and delay pedals | Active; Thonk £4.99, in stock | soundsemiconductor.com | Easy once its stage count and swing are read off its sheet: one row in `BBD_CHIPS`. |

### VCAs, OTAs and multipliers

| Chip | What it is | Opens | Status, where, price | Datasheet | Model |
|---|---|---|---|---|---|
| SSI2164 | Quad exponential VCA, current in and out | Quad VCA, voltage-controlled mixer, a compressor, a panner | Active; Thonk £3.80, in stock | [ssi2164](https://www.soundsemiconductor.com/downloads/ssi2164datasheet.pdf) | Easy: a decibel-law gain block like `VcaCompander`. |
| V2164D / AS2164 | The same quad VCA, other makers | As above (pin for pin) | V2164D scarce (sold out); AS2164 €5.61 at Electric Druid | [V2164](https://electricdruid.net/wp-content/uploads/2015/07/V2164.pdf) | Easy: the same block. |
| SSI2162 | Dual VCA, decibel law | A stereo VCA, a two-channel compressor | Active; Thonk £3.29, in stock | [ssi2162](https://www.soundsemiconductor.com/downloads/ssi2162datasheet.pdf) | Easy. |
| AS3360A | Dual VCA, linear and exponential inputs | A two-channel VCA module with both response curves | Active; Electric Druid €6.00, 313 in stock | Alfa (alfatriode.lv, link not confirmed) | Easy. |
| AS3080E | OTA, a clone of the old CA3080 | OTA phasers, tremolos, compressors and filters from older schematics | Active; Electric Druid €4.38 | [AS3080E](https://alfatriode.lv/eng/sc/AS3080E.pdf) | Easy: the solver's `OTA` part, without the LM13700's buffer. |
| THAT 2180 | Studio-grade decibel VCA | A studio bus compressor | **End of life** Sep 2026; leftover stock, Farnell £15.26 | [THAT 2180](https://www.thatcorp.com/datashts/THAT_2180-Series_Datasheet.pdf) | Easy, but don't design a kit around it. Use the SSI2162. |
| AD633 | Four-quadrant analog multiplier | Ring modulator, VCA, frequency doubler | In production; Mouser about $20.85 | [AD633](https://www.analog.com/en/products/ad633.html) | Easy: X·Y/10 V plus Z, a controlled source in the solver. |
| MC1496DR2G | Balanced modulator | Ring modulator and AM | Only the SOIC reel is active; through-hole parts obsolete | [MC1496](https://www.onsemi.com/products/custom-assp/audio-video-assp/audio-assp/mc1496) | Medium: a Gilbert cell from the BJT part. The AD633 is easier to buy and to model. |

### VCOs, filters and envelopes (Eurorack chips)

| Chip | What it is | Opens | Status, where, price | Datasheet | Model |
|---|---|---|---|---|---|
| AS3340 | VCO: saw, triangle, pulse, exponential and linear FM, sync | A one-chip VCO module, a polysynth voice | Active; Electric Druid €7.50, 473 in stock | [AS3340](https://alfatriode.lv/eng/sc/AS3340.pdf) | Easy: Q Saw's core equation, with a triangle and sync added. |
| CEM3340 rev G | The original VCO, made again | As above | Active; Electric Druid €14, 43 in stock | [CEM3340](https://electricdruid.net/wp-content/uploads/2020/02/CEM33403345-VCO.pdf) | Easy: the same model. |
| SSI2130 | VCO with built-in wave shaping | A smaller VCO module (QFN, needs a carrier board to hand-solder) | Active; Thonk £4.99, in stock | [ssi2130](https://www.soundsemiconductor.com/downloads/ssi2130datasheet.pdf) | Medium. |
| AS3320 | 4-pole OTA low-pass with resonance | 24 dB VCF module | Active; Electric Druid €6.50, 364 in stock | [AS3320](https://electricdruid.net/wp-content/uploads/2017/06/AS3320.pdf) | Medium: four OTA stages and a feedback path in the solver. |
| SSI2144 | 4-pole ladder-style low-pass | 24 dB VCF with a gentler resonance | Active; Thonk £3.75, in stock | [ssi2144](https://www.soundsemiconductor.com/downloads/ssi2144datasheet.pdf) | Medium: like Q Ladder's stage equations. |
| SSI2140 | Multimode VCF | A filter with low, band and high pass on a switch | Active; Thonk £3.10, in stock | [ssi2140](https://www.soundsemiconductor.com/downloads/ssi2140datasheet.pdf) | Medium. |
| AS3310 | ADSR envelope generator | A full ADSR module (Q Swell has only attack and release) | Active; Electric Druid €6.50, 343 in stock | [AS3310](https://alfatriode.lv/eng/sc/AS3310.pdf) | Easy: an RC with four states, run per sample. |

### Logic, clocks and timers

| Chip | What it is | Opens | Status, where, price | Datasheet | Model |
|---|---|---|---|---|---|
| CD4040B | 12-stage binary divider | Clock divider module, sub-octaves to −12 | Active (TI); Newark ~$1.15, in stock | [CD4040B](https://www.ti.com/lit/gpn/CD4040B) | Easy: `new Ripple(12)`. |
| CD4015B | Dual 4-bit shift register | Random looping sequencer, a stepped chaos voice (a shift register fed back on itself) | Active; TME $1.19, in stock | [CD4015B](https://www.ti.com/lit/gpn/CD4015B) | Easy: a short shift class beside `Ripple`. |
| SN74HC595 | 8-bit shift register with latch | A looping random sequencer with an R-2R DAC, LED rows | Active; DigiKey $1.64, in stock | [SN74HC595](https://www.ti.com/lit/gpn/SN74HC595) | Easy. |
| CD4093B | Quad Schmitt NAND | Gated drone boxes: oscillators that start and stop on a gate | Active; TME $0.62 (0 in stock there) | [CD4093B](https://www.ti.com/lit/gpn/CD4093B) | Easy: `SchmittOsc` with a gate input. |
| CD4060B | 14-stage counter with its own oscillator | A one-chip clock and divider for a sequencer or a drone | Active; TME $0.86, in stock | [CD4060B](https://www.ti.com/lit/gpn/CD4060B) | Easy: `SchmittOsc` into `Ripple`. |
| CD4051B | 8 to 1 analog multiplexer | Sequential switch, an 8-step sequencer without a 4017 row of diodes | Active; TME $0.64 | [CD4051B](https://www.ti.com/lit/gpn/CD4051B) | Easy: eight `VarR` switches, as the CD4066 is now. |
| TLC555 | CMOS 555 | Low-current clocks for battery pedals; a 555 that runs on 3 V | Active; DigiKey ~$1.22 | [TLC555](https://www.ti.com/lit/gpn/TLC555) | Easy: `Timer555` with its own thresholds and current. |

### Switches and optos

| Chip | What it is | Opens | Status, where, price | Datasheet | Model |
|---|---|---|---|---|---|
| DG411DJ+ | Quad low-resistance analog switch | Silent bypass and true switching on ±15 V, a voltage-controlled switch module | Active (ADI); JLC/LCSC ~$10.27. The Vishay part is obsolete. | [DG411](https://www.analog.com/en/products/dg411.html) | Easy: `VarR` with a lower on-resistance. |
| H11F1M | Photo-FET opto | A smooth optical tremolo or VCA without an LDR's lag | Active (onsemi); LCSC ~$1.55 | [H11F1M](https://www.onsemi.com/pdf/datasheet/h11f1m-d.pdf) | Medium: an LED driving a JFET's resistance, fast. |
| NSL-32 | LED and LDR in one sealed part (vactrol) | Opto compressor, tremolo, low-pass gate | Active at DigiKey (~$4) | advancedphotonix.com | Easy: the solver's `LDR` part, with this part's times. |

### Op-amps and comparators

| Chip | What it is | Opens | Status, where, price | Datasheet | Model |
|---|---|---|---|---|---|
| LM311 | Comparator with an open-collector output | Clean gate and trigger outputs, square-up stages | Active; DigiKey $0.49 | [LM311](https://www.ti.com/lit/gpn/LM311) | Easy: an op-amp with no feedback and a pulled-up output. |
| CA3140EZ | BiMOS op-amp, tiny input current | Sample and hold, slow envelope followers | Production (Renesas); LCSC ~$1.02 | renesas.com | Easy: one row in `OPAMPS`. |
| LM3900 | Quad Norton (current-input) op-amp | The older single-supply synth circuits (VCOs, filters) | Active on TI's page; DigiKey ~$0.65 | [LM3900](https://www.ti.com/lit/gpn/LM3900) | Medium: its inputs are currents, a new part kind. |

### Converters and DSP

| Chip | What it is | Opens | Status, where, price | Datasheet | Model |
|---|---|---|---|---|---|
| MCP4728 | Quad 12-bit DAC on I²C | Four CV outputs: a quad MIDI-to-CV, an LFO bank | Active; LCSC ~$1.94 | [MCP4728](https://www.microchip.com/en-us/product/MCP4728) | Easy: Q Keys' MCP4822 code, four channels. |
| AD9833 | DDS waveform generator | A precise digital VCO, a tuner's reference tone | Active; DigiKey ~$15 | [AD9833](https://www.analog.com/media/en/technical-documentation/data-sheets/AD9833.pdf) | Easy: a phase accumulator. |
| PCM3060 | 24-bit stereo audio codec | Audio in and out for a microcontroller pedal or module | Active; DigiKey $5.78 (pick this over the out-of-stock AK4558) | [PCM3060](https://www.ti.com/lit/gpn/PCM3060) | Easy: a sample rate and a bit depth, as `DspBlock`'s converters are. |
| ADAU1701 | DSP with converters built in | A programmable effects pedal, a speaker EQ | Active; DigiKey ~$14.68 (10-week lead) | [ADAU1701](https://www.analog.com/media/en/technical-documentation/data-sheets/ADAU1701.pdf) | Hard: its programs are graphs to run, not a circuit. |

### Power and meters

| Chip | What it is | Opens | Status, where, price | Datasheet | Model |
|---|---|---|---|---|---|
| TDA2003 (UTC) | 10 W power amp | A practice amp or a small powered speaker, a step up from the LM386 | UTC part active; LCSC ~$0.20 | UTC TDA2003 | Medium: like the LM386 block, with more current and its own clipping. |
| LM3915 (XBLW clone) | 10-LED bar driver, 3 dB steps | VU meters on modules and pedals | The TI original is gone; the XBLW clone is $0.55 at LCSC | XBLW datasheet on LCSC | Easy: comparators against a log ladder. |
| LM3916 (XBLW clone) | The same driver with a VU scale | A true VU meter | XBLW clone at LCSC | as above | Easy. |

### Gone (for reference)

XR2206 (function generator: obsolete, no clone), TDA2030A (obsolete at ST), SSM2164 (obsolete; use the SSI2164), MC1496 through-hole parts. THAT 4301 is discontinued too, though the sim models it.

## In the sim already, but no piece yet

These are in `packages/gear/src/circuit` (from [#7688](https://github.com/QuinnsCode/RustyBuns/issues/7688)) without a pedal or module you can build:

| Chip | Where | Still needed |
|---|---|---|
| V3207D, V3205SD, MN3xxx BBDs | `BBD_CHIPS` | A chorus pedal and a long-delay pedal. The V3207D is scarce (Electric Druid has had none since 2022; stompboxparts lists it at $4.20). The V3205SD is $11 at stompboxparts. |
| FV-1 | `DSP_CHIPS` | A reverb pedal board. $15 at stompboxparts ([datasheet](https://experimentalnoize.com/manuals/FV-1.pdf)). |
| CD4024, CD4013 as dividers | `Ripple` | The octave-down pedal (build order #3). |
| LM308, JRC4558 | `OPAMPS` | Their distortion and overdrive boards ([#7676](https://github.com/QuinnsCode/RustyBuns/issues/7676)). |
| THAT4301 | `COMPANDER_CHIPS` | Discontinued: build a compressor on the SSI2162 instead. |
| CD4066, CD4053 | the solver's `VarR` | A switching piece (a stutter or a channel switcher). |
| THAT340, SSM2212 | matched pairs | Used on the wall; each costs about $10, so kits should use them sparingly. |
| PT2399, LM386 | blocks | Pedals in [#8129](https://github.com/QuinnsCode/RustyBuns/pull/8129). |
