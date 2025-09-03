import { beforeAll, beforeEach, afterAll, afterEach, describe, expect, it } from "@jest/globals";
import * as puppeteer from "puppeteer";
import { ScriptRewrite, ScriptRewriteDecorator } from "../../src/index.mjs";
import CacheDecorator from "@aguidrevitch/fpo-cache-decorator";
import DebugDecorator from "@aguidrevitch/fpo-debug-decorator";
import * as cheerio from "cheerio";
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
    minify: false,
    sourcemap: false,
    write: false
});

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("load order", () => {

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
        page = await browser.newPage({ waitUntil: "load" });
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

    it("test load order fires properly", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/interception/page.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.goto(`http://localhost:${port}/interception/page.html`);

        const result = await page.waitForFunction(() => window.wsf_turnstile_loaded === true, { timeout: 3000 });
        expect(result.jsonValue()).resolves.toEqual(true);
    });

    it("non-javascript script interception", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/interception/page-ld-json.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.goto(`http://localhost:${port}/interception/page-ld-json.html`);

        const result = await page.waitForFunction(() => document.querySelectorAll("body script").length === 2, { timeout: 3000 });
        expect(result.jsonValue()).resolves.toEqual(true);

        const content = await page.content();
        const $ = cheerio.load(content);

        const ldJson = $("script[type=\"application/ld+json\"]");
        expect(ldJson.length).toEqual(1);
        expect(ldJson.html()).toEqual("{}");
    });

    it("Object.defineProperties interception", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/interception/page-object-defineProperties.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.goto(`http://localhost:${port}/interception/page-object-defineProperties.html`);

        const result = await page.waitForFunction(() =>  Object.getOwnPropertySymbols(window).length === 1, { timeout: 3000 });
        expect(result.jsonValue()).resolves.toEqual(true);

        const properties = await page.waitForFunction(() =>  Object.getOwnPropertySymbols(window).map(prop => prop.toString()), { timeout: 3000 });
        expect(properties.jsonValue()).resolves.toEqual(["Symbol(c)"]);
    });

    it("document.createElement interception 1", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/interception/page-document-createElement.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.goto(`http://localhost:${port}/interception/page-document-createElement.html`);

        await page.waitForFunction(() => window.previous, { timeout: 2000 });
        const [previous] = await page.evaluate(() => [window.previous]);
        expect(previous).toEqual("previous");
        await new Promise(resolve => setTimeout(resolve, 1000));
    });

    it("document.createElement interception 2", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/interception/page-document-createElement-2.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.goto(`http://localhost:${port}/interception/page-document-createElement-2.html`);

        await page.waitForFunction(() => window.previous, { timeout: 2000 });
        const [previous] = await page.evaluate(() => [window.previous]);
        expect(previous).toEqual("previous");
        await new Promise(resolve => setTimeout(resolve, 1000));
    });

});