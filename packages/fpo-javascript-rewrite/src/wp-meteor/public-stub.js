import { EVENT_THE_END } from "@aguidrevitch/fpo-inpage-events";
window.addEventListener("load", () => window.dispatchEvent(new Event(EVENT_THE_END)));