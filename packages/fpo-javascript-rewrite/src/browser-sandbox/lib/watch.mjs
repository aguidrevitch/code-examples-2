export default (EVENT_SCROLL_TO_REVEAL_ANIMATIONS) => {
    let hasMutationsInViewport = false;

    // have to inline "@aguidrevitch/fpo-browser-utils" isElementInViewport
    // because we export the watch as function.toString()
    const isElementInViewport = (el) => {
        if (!el.offsetParent) {
            return false;
        }
        const rect = el.getBoundingClientRect();
    
        // Check if any part of the element is within the viewport
        const vertInView = (rect.top <= window.innerHeight) && ((rect.top + rect.height) >= 0);
        const horInView = (rect.left <= window.innerWidth) && ((rect.left + rect.width) >= 0);
    
        return (vertInView && horInView);
    };
    
    const observer = new MutationObserver(mutations => {
        for (const mutation of mutations) {
            mutation.addedNodes.forEach(node => {
                if (document.body.contains(node) && !["STYLE", "SCRIPT", "LINK"].includes(node.tagName) && isElementInViewport(node)) {
                    hasMutationsInViewport = true;
                }
            });
            mutation.removedNodes.forEach(node => {
                if (document.body.contains(mutation.target) && !["STYLE", "SCRIPT", "LINK"].includes(node.tagName) && isElementInViewport(mutation.target)) {
                    hasMutationsInViewport = true;
                }
            });
        }
    });

    // starting MutationObserver on DOMContentLoaded is the best we can do
    // otherwise we can't distinguish between mutations that happened before and after the page was loaded
    // we basically need this to capture MOST of the mutations, not all of them
    // this is our best bet
    document.addEventListener("DOMContentLoaded", () => {
        observer.observe(document.documentElement, {
            childList: true,
            subtree: true,
        });
    });

    // we have to stop the observer before the page is scrolled
    if (EVENT_SCROLL_TO_REVEAL_ANIMATIONS) {
        window.addEventListener(EVENT_SCROLL_TO_REVEAL_ANIMATIONS, () => {
            observer.disconnect();
        });
    } else {
        console.warn("EVENT_SCROLL_TO_REVEAL_ANIMATIONS is not defined in fpo-javascript-rewrite");
    }
    window.addEventListener("has-viewport-changes:collect", () => {
        window.dispatchEvent(
            new CustomEvent("has-viewport-changes", { detail: { hasMutationsInViewport } })
        );
    });
};