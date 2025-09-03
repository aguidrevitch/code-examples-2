import esbuild from "esbuild";
import { build as buildLazyload } from "@aguidrevitch/fpo-inpage-lazyload";

const installCode = await esbuild.build({
    entryPoints: [new URL("../browser-sandbox/index.mjs", import.meta.url).pathname],
    bundle: true,
    globalName: "scriptRewrite",
    minify: !process.env.DEBUG,
    sourcemap: true,
    write: false,
});

const lazyloadCode = await buildLazyload({
    bundle: true,
    minify: !process.env.DEBUG,
    sourcemap: false,
    treeShaking: true,
    define: {
        "process.env.DEBUG": process.env.DEBUG ? "true" : "false",
        "process.env.SPO": "true",
    },
    write: false
});

const wpMeteorCode = await esbuild.build({
    entryPoints: [new URL("../wp-meteor/public.js", import.meta.url).pathname],
    bundle: true,
    minify: !process.env.DEBUG,
    sourcemap: false,
    treeShaking: true,
    define: {
        "process.env.DEBUG": process.env.DEBUG ? "true" : "false",
        "process.env.SPO": "true",
    },
    write: false
});

const wpMeteorCodeStub = await esbuild.build({
    entryPoints: [new URL("../wp-meteor/public-stub.js", import.meta.url).pathname],
    bundle: true,
    minify: !process.env.DEBUG,
    sourcemap: false,
    treeShaking: true,
    define: {
        "process.env.DEBUG": process.env.DEBUG ? "true" : "false",
        "process.env.SPO": "true",
    },
    write: false
});

const ieRedirectCode = await esbuild.build({
    entryPoints: [new URL("../wp-meteor/ie-redirect.js", import.meta.url).pathname],
    bundle: true,
    minify: !process.env.DEBUG,
    sourcemap: false,
    treeShaking: true,
    define: {
        "process.env.DEBUG": process.env.DEBUG ? "true" : "false",
        "process.env.SPO": "true",
    },
    write: false
});

export const install = installCode.outputFiles[0].text;
export const lazyload = lazyloadCode.outputFiles[0].text;
export const wpMeteor = wpMeteorCode.outputFiles[0].text;
export const wpMeteorStub = wpMeteorCodeStub.outputFiles[0].text;
export const ieRedirect = ieRedirectCode.outputFiles[0].text;
