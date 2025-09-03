const onload = document.currentScript.onload;
document.currentScript.onload = void 0;
onload({
    install: () => {
        load("enot", true);
    }
});