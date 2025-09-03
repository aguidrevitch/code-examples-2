// Test via a getter in the options object to see if the passive property is accessed
const listenerOptions = {};

((w, p) => {
    try {
        const opts = Object.defineProperty({}, p, {
            get: function () {
                return listenerOptions[p] = true;
            }
        });
        w.addEventListener(p, null, opts);
        w.removeEventListener(p, null, opts);
    } catch {
        // do nothing
    }
})(window, "passive");

export default listenerOptions;
