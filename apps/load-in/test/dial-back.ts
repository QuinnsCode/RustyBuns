// Loaded before every test file (bunfig.toml). The files share one process and run in whatever order the disk lists them,
// and the difficulty dial is one value for all of them: a test that left it on Crew made the next file's loads lighter and
// its cart faster (#7900). So the dial goes back to Sim after each test, whoever turned it.
import { afterEach } from "bun:test";
import { setDial } from "../src/assists.ts";

afterEach(() => { setDial("sim"); });
