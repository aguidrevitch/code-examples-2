import esbuild from "esbuild";

esbuild.build({
    entryPoints: [
        "src/wp-meteor/public.js",
        "src/wp-meteor/ie-redirect.js",
        "src/wp-meteor/includes/literals.js",
        "src/wp-meteor/includes/elementor/animations.js",
        "src/wp-meteor/includes/elementor/device-mode.js",
        "src/wp-meteor/includes/elementor/pp-menu.js",
        "src/wp-meteor/includes/mocks/jquery.js",
        "src/wp-meteor/includes/utils/delta.js",
        "src/wp-meteor/includes/utils/dispatcher.js",
        "src/wp-meteor/includes/utils/event-emitter.js",
        "src/wp-meteor/includes/utils/listener-options.js",
    ],
    sourcemap: true,
    minify: false,
    define: {
        "process.env.SPO": "false",
    },
    outdir: "assets/page-speed-optimizer/",
});