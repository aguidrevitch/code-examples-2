import esbuild from "esbuild";

const build = (opts) => esbuild.build({
    entryPoints: [new URL("./wp-meteor/public.js", import.meta.url).pathname],
    bundle: true,
    ...opts
});

const buildStub = (opts) => esbuild.build({
    entryPoints: [new URL("./wp-meteor/public-stub.js", import.meta.url).pathname],
    bundle: true,
    ...opts
});

const buildIERedirect = (opts) => esbuild.build({
    entryPoints: [new URL("./wp-meteor/ie-redirect.js", import.meta.url).pathname],
    bundle: true,
    ...opts
});

export {
    build,
    buildStub,
    buildIERedirect,
};