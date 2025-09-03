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
import { EVENT_THE_END } from "@aguidrevitch/fpo-inpage-events";

const es6code = await build({
    define: {
        "process.env.DEBUG": "true",
        "process.env.SPO": "false",
    },
    minify: false,
    sourcemap: false,
    write: false
});

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("element.isConnected tests", () => {

    let browser, page, port, server, cacheDecorator;

    beforeAll(async () => {

        const root = path.join(__dirname, "static-server");
        const serve = serveStatic(root, { index: ["index.html", "index.htm"] });
        port = await getPort();

        server = createServer((req, res) => {
            serve(req, res, finalhandler(req, res));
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
        page = await browser.newPage();
        await DebugDecorator.decorate({ page });

        cacheDecorator = new CacheDecorator({ headers: { "user-agent": "Mozilla/5.0" } });
        await cacheDecorator.decorate({ page });
    });

    afterEach(async () => {
        // await page.close();
    });

    afterAll(async () => {
        server.closeAllConnections();
        server.close();
        // await browser.close();
        await browser.process().kill();
    });

    it("element.isConnected async", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/is-connected/page-async.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.evaluateOnNewDocument((EVENT_THE_END) => {
            window.addEventListener(EVENT_THE_END, () => window.theEndFired = true);
        }, EVENT_THE_END);

        await page.goto(`http://localhost:${port}/is-connected/page-async.html`);
        await page.waitForFunction(() => window.theEndFired, { timeout: 2000 });
        const [theEndFired] = await page.evaluate(() => [window.theEndFired]);
        expect(theEndFired).toEqual(true);
    });

    it("element.isConnected defer", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/is-connected/page-defer.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.evaluateOnNewDocument((EVENT_THE_END) => {
            window.addEventListener(EVENT_THE_END, () => window.theEndFired = true);
        }, EVENT_THE_END);

        await page.goto(`http://localhost:${port}/is-connected/page-defer.html`);
        await page.waitForFunction(() => window.theEndFired, { timeout: 2000 });
        const [theEndFired] = await page.evaluate(() => [window.theEndFired]);
        expect(theEndFired).toEqual(true);
    });

    it("element.isConnected default", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/is-connected/page-default.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.evaluateOnNewDocument((EVENT_THE_END) => {
            window.addEventListener(EVENT_THE_END, () => window.theEndFired = true);
        }, EVENT_THE_END);

        await page.goto(`http://localhost:${port}/is-connected/page-default.html`);
        await page.waitForFunction(() => window.theEndFired, { timeout: 2000 });
        const [theEndFired] = await page.evaluate(() => [window.theEndFired]);
        expect(theEndFired).toEqual(true);
    });

    it("element.isConnected reinsert", async () => {
        // even though the script was removed from the DOM,
        // it will get inserted later and will still work as we will fix its src and type
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/is-connected/page-reinsert.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.evaluateOnNewDocument((EVENT_THE_END) => {
            window.addEventListener("loadInfusionRecaptcha", () => window.loadInfusionRecaptcha = true);
            window.addEventListener(EVENT_THE_END, () => window.theEndFired = true);
        }, EVENT_THE_END);

        await page.goto(`http://localhost:${port}/is-connected/page-reinsert.html`);
        await page.waitForFunction(() => window.theEndFired && window.loadInfusionRecaptcha, { timeout: 2000 });
        const [theEndFired, loadInfusionRecaptcha] = await page.evaluate(() => [window.theEndFired, window.loadInfusionRecaptcha]);
        expect(theEndFired).toEqual(true);
        expect(loadInfusionRecaptcha).toEqual(true);
    });
});