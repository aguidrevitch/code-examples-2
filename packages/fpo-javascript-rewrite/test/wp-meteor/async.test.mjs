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
    minify: false,
    sourcemap: false,
    write: false
});

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("async tests", () => {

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

    it("async defer", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/async/page.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.evaluateOnNewDocument(() => {
            window.addEventListener("loadInfusionRecaptcha", () => window.loadInfusionRecaptcha = true);
        });

        await page.goto(`http://localhost:${port}/async/page.html`);
        await page.waitForFunction(() => window.loadInfusionRecaptcha, { timeout: 2000 });
        const [loadInfusionRecaptcha] = await page.evaluate(() => [window.loadInfusionRecaptcha]);
        expect(loadInfusionRecaptcha).toEqual(true);
    });


    it("async injection", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/async/page-2.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.evaluateOnNewDocument(() => {
            window.addEventListener("loadInfusionRecaptcha", () => window.loadInfusionRecaptcha = true);
            window.addEventListener("finalLoaded", () => window.finalLoaded = true);
        });

        await page.goto(`http://localhost:${port}/async/page-2.html`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        await page.waitForFunction(() => window.loadInfusionRecaptcha, { timeout: 2000 });
        const [loadInfusionRecaptcha] = await page.evaluate(() => [window.loadInfusionRecaptcha]);
        expect(loadInfusionRecaptcha).toEqual(true);

        await page.waitForFunction(() => window.finalLoaded, { timeout: 2000 });
        const [finalLoaded] = await page.evaluate(() => [window.finalLoaded]);
        expect(finalLoaded).toEqual(true);
    });

    it("async injection mutationobserver", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/async/page-3.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.evaluateOnNewDocument(() => {
            window.addEventListener("previous", (e) => window.previousValue = e.detail);
        });

        await page.goto(`http://localhost:${port}/async/page-3.html`);
        await new Promise(resolve => setTimeout(resolve, 1000));

        await page.waitForFunction(() => window.previousValue, { timeout: 2000 });
        const [previousValue] = await page.evaluate(() => [window.previousValue]);
        expect(previousValue).toEqual("previous");
    });
});