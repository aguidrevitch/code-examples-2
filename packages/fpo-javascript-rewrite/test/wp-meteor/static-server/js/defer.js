window.dispatchEvent(new CustomEvent("previous", { detail: previous }));
window.dispatchEvent(new CustomEvent("version", { detail: elementorFrontendConfig.version }));
window.BreakdanceHeaderBuilder = class {
    constructor() {
        window._BreakdanceHeaderBuilder = "BreakdanceHeaderBuilder";
    }
}