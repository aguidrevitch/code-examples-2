window.func = function () {
    // won't trigger unless func() is called
    console.log("dispatching jquery.ready");
    document.dispatchEvent(new CustomEvent("jquery.ready", { detail: 0 }));
}