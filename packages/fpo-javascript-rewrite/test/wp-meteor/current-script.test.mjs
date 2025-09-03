import { beforeAll, beforeEach, afterAll, afterEach, describe, expect, it } from "@jest/globals";
import * as puppeteer from "puppeteer";
import { ScriptRewrite, ScriptRewriteDecorator } from "../../src/index.mjs";
import CacheDecorator from "@aguidrevitch/fpo-cache-decorator";
import DebugDecorator from "@aguidrevitch/fpo-debug-decorator";
// import * as cheerio from "cheerio";
import * as path from "path";
import * as url from "url";
import getPort from "get-port";
import serveStatic from "serve-static";
import finalhandler from "finalhandler";
import { createServer } from "http";
import { build } from "../../src/wp-meteor.mjs";

const es6code = await build({
    define: {
        "process.env.DEBUG": "true",
        "process.env.SPO": "false",
    },
    minify: true,
    sourcemap: false,
    write: false
});

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("document.currentScript tests", () => {

    let browser, page, port, server, cacheDecorator, delays = {};

    beforeAll(async () => {

        const root = path.join(__dirname, "static-server");
        const serve = serveStatic(root, { index: ["index.html", "index.htm"] });
        port = await getPort();

        server = createServer((req, res) => {
            if (delays[req.url]) { // .replace(/\?.*/, "")]) {
                if (process.env.DEBUG)
                    console.log("delaying ", req.url, "for", delays[req.url], "ms");
                setTimeout(() => {
                    serve(req, res, finalhandler(req, res));
                }, delays[req.url]);
            } else {
                serve(req, res, finalhandler(req, res));
            }
        }).listen(port);

        browser = await puppeteer.launch({
            args: [
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
                "--disable-web-security",
                "--disable-site-isolation-trials",
                "--no-zygote",
            ],
            devtools: false,
            headless: true,
            ignoreHTTPSErrors: true,
            slowMo: 0
        });
    });

    beforeEach(async () => {
        delays = {};
        page = await browser.newPage();
        await DebugDecorator.decorate({ page });

        cacheDecorator = new CacheDecorator({ headers: { "user-agent": "Mozilla/5.0" } });
        await cacheDecorator.decorate({ page });
    });

    afterEach(async () => {
        // await page.close();
        await new Promise(resolve => setTimeout(resolve, 1000));
    });

    afterAll(async () => {
        server.closeAllConnections();
        server.close();
        // await browser.close();
        await browser.process().kill();
    });

    it("document.currentScript", async () => {
        await ScriptRewriteDecorator.decorate({ page });

        // inject lazyload, then reload
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/current-script/page.html`);

        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });
        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay:0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.setJavaScriptEnabled(true);
        await page.evaluateOnNewDocument(() => {
            window.addEventListener("current-script-attribute", e => window.currentScriptAttribute = e.detail);
            window.addEventListener("current-script-property", e => window.currentScriptProperty = e.detail);
        });
        await page.goto(`http://localhost:${port}/current-script/page.html`);
        // await page.waitForFunction(() => window.currentScript, { timeout: 1000 });
        await new Promise(resolve => setTimeout(resolve, 1000));
        const [currentScriptAttribute,currentScriptProperty]  = await page.evaluate(() => [window.currentScriptAttribute, window.currentScriptProperty]);
        expect(currentScriptAttribute).toEqual(`http://localhost:${port}/js/current-script.js`);
        expect(currentScriptProperty).toEqual(`http://localhost:${port}/js/current-script.js`);
    });

});