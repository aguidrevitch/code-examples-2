window.func2 = function () {
    // won't trigger unless func2() is called
    console.log("dispatching window.func2");
    load("window.func2.0", true)
    // document.dispatchEvent(new CustomEvent("window.func2", { detail: 0 }));
}