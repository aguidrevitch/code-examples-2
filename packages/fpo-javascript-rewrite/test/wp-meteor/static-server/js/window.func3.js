window.func3 = function () {
    // won't trigger unless func3() is called
    console.log("dispatching window.func3");
    load("window.func3.0", true)
    // document.dispatchEvent(new CustomEvent("window.func2", { detail: 0 }));
}