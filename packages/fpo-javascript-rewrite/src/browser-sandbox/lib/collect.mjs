export default () => {
    return new Promise(resolve => {
        // window.addEventListener("mutations", e => console.log("mutations", e.detail));
        window.addEventListener("has-viewport-changes", e => resolve(e.detail));
        window.dispatchEvent(new CustomEvent("has-viewport-changes:collect"));
    });
};
