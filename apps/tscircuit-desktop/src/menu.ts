// The Cmd/Ctrl+K menu: the app's main buttons, marked data-cmd in the components.
import { addCommands, buttonCommand } from "@rustybuns/util/commands";
import { mountPalette } from "@rustybuns/util/palette";

addCommands([
  buttonCommand('[data-cmd="open-folder"]', { name: "circuit_open_folder", title: "Open a folder", description: "Pick the folder of tscircuit boards to work in." }),
  buttonCommand('[data-cmd="save"]', { name: "circuit_save", title: "Save the file", description: "Write the open code file to disk." }),
  buttonCommand('[data-cmd="switch"]', { name: "circuit_switch_folder", title: "Switch folder", description: "Close this project and pick another." }),
  buttonCommand('[data-cmd="compare"]', { name: "circuit_compare_engines", title: "Compare engines", description: "Run the Rust and TypeScript analyzers on this board and time them." }),
  buttonCommand('[data-cmd="export-gerbers"]', { name: "circuit_export_gerbers", title: "Export Gerbers", description: "Save Gerbers and the drill file as a zip for a board maker." }),
]);
mountPalette({ button: true });
