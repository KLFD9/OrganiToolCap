import group from "../assets/cap/logo_CAP_solo_purple.svg?raw";
import byCap from "../assets/cap/logo-bycap.svg?raw";
import engine from "../assets/cap/logo-engine.svg?raw";

import generateur from "../assets/cap/logo-generateur.svg?raw";
import marine from "../assets/cap/logo-marine.svg?raw";
import rental from "../assets/cap/logo-rental.svg?raw";
import td from "../assets/cap/logo-td.svg?raw";

export const marks = { group, byCap, engine, generateur, marine, rental, td };
export function whiteMark(id: keyof typeof marks) {
  return "data:image/svg+xml," + encodeURIComponent(marks[id].replace(/#472F74|#28295E/gi, "#FFFFFF"));
}
