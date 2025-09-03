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
import * as cheerio from "cheerio";
import { EVENT_THE_END } from "@aguidrevitch/fpo-inpage-events";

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

describe("jquery tests", () => {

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

    it("jquery.ready when jquery excluded", async () => {
        await page.goto(`http://localhost:${port}/jquery/page.html`);
        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 1000};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });
        await cacheDecorator.remove({ method: "GET", url: `http://localhost:${port}/js/slow.js` });

        await page.evaluateOnNewDocument(() => {
            window.jqueryReady = [];
            document.addEventListener("jquery.ready", () => window.jqueryReady.push(performance.now()));
        });

        delays["/js/slow.js"] = 1000;
        await page.goto(`http://localhost:${port}/jquery/page.html`);

        await page.waitForFunction(() => window.jqueryReady.length === 7, { timeout: 3000 });
        const result = await page.evaluate(() => window.jqueryReady);

        expect(result.length).toEqual(7);
        // one would expect 2000 < a < 3000
        // but we fire all the event listeners for excluded tests instantly
        // because of 
        // https://wordpress.org/support/topic/meteor-blocks-contact-form-email/
        expect(result.filter(a => a < 1000)).toEqual([]);
        expect(result.filter(a => a > 2000)).toEqual([]);

        const content = await page.content();
        expect(content).toMatch(/<h1>jQuery ready<\/h1>/);
    });

    it("jquery.ready when jquery delayed, no jquery migrate", async () => {
        await ScriptRewriteDecorator.decorate({ page });

        // inject lazyload, then reload
        await page.goto(`http://localhost:${port}/jquery/page.html`);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 1000};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });
        await cacheDecorator.remove({ method: "GET", url: `http://localhost:${port}/js/slow.js` });

        await page.evaluateOnNewDocument(() => {
            window.jqueryReady = [];
            document.addEventListener("jquery.ready", () => window.jqueryReady.push(performance.now()));
        });

        delays["/js/slow.js"] = 1000;
        await page.goto(`http://localhost:${port}/jquery/page.html`);

        // console.log(await page.content());
        await page.waitForFunction(() => window.jqueryReady.length === 7, { timeout: 3000 });
        const result = await page.evaluate(() => window.jqueryReady);

        expect(result.length).toEqual(7);
        // initially there was a < 1000 = [] and a > 2000 = []
        // but slow.js is delayed by 1 second,
        // then rdelay is also 1 second, 
        // so real interval is a < 2000 = [] and a > 3000 = []
        // the error was because wp-meteor wasn't respecting the rdelay
        expect(result.filter(a => a < 2000)).toEqual([]);
        expect(result.filter(a => a > 3000)).toEqual([]);

        const content = await page.content();
        expect(content).toMatch(/<h1>jQuery ready<\/h1>/);
    });

    it("jquery.ready when jquery delayed and jquery-migrate present", async () => {
        await ScriptRewriteDecorator.decorate({ page });

        // inject lazyload, then reload
        await page.goto(`http://localhost:${port}/jquery-migrate/page.html`);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });
        await page.evaluate(() => {
            const scripts = [...document.querySelectorAll("script")];
            for (let script of [scripts[0], scripts[1], scripts[5]]) {
                script.type = "text/javascript";
                if (script.hasAttribute("data-wpmeteor-src")) {
                    script.src = script.getAttribute("data-wpmeteor-src");
                }
                script.removeAttribute("data-wpmeteor-src");
                // just for readability if need to dump the page
                script.removeAttribute("data-wpmeteor-after");
            }
        });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 1000};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });
        await cacheDecorator.remove({ method: "GET", url: `http://localhost:${port}/js/slow.js` });

        await page.evaluateOnNewDocument(() => {
            window.jqueryReady = [];
            document.addEventListener("jquery.ready", () => window.jqueryReady.push(performance.now()));
        });

        delays["/js/slow.js"] = 1000;
        await page.goto(`http://localhost:${port}/jquery-migrate/page.html`);

        // console.log(await page.content());
        await page.waitForFunction(() => window.jqueryReady.length === 7, { timeout: 3000 });
        const result = await page.evaluate(() => window.jqueryReady);

        expect(result.length).toEqual(7);
        // initially there was a < 1000 = [] and a > 2000 = []
        // but slow.js is delayed by 1 second,
        // then rdelay is also 1 second, 
        // so real interval is a < 2000 = [] and a > 3000 = []
        // the error was because wp-meteor wasn't respecting the rdelay
        expect(result.filter(a => a < 2000).length).toEqual(1);
        expect(result.filter(a => a > 3000).length).toEqual(0);

        const content = await page.content();
        expect(content).toMatch(/<h1>jQuery ready<\/h1>/);
    });

    it("jquery click rdelay 0", async () => {
        await ScriptRewriteDecorator.decorate({ page });

        // inject lazyload, then reload
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/jquery/page-3.html`);

        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });
        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay:0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.setJavaScriptEnabled(true);
        await page.goto(`http://localhost:${port}/jquery/page-3.html`);
        await page.click("#clickme");
        await new Promise(resolve => setTimeout(resolve, 1000));
        // console.log(await page.content());

        const content = await page.content();
        expect(content).toMatch(/<h1>jQuery ready<\/h1>/);
    });

    it("jquery click rdelay 1000", async () => {
        await ScriptRewriteDecorator.decorate({ page });

        // inject lazyload, then reload
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/jquery/page-3.html`);

        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });
        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay:1000};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.setJavaScriptEnabled(true);
        await page.goto(`http://localhost:${port}/jquery/page-3.html`);
        await page.click("#clickme");
        await new Promise(resolve => setTimeout(resolve, 1000));
        // console.log(await page.content());

        const content = await page.content();
        expect(content).toMatch(/<h1>jQuery ready<\/h1>/);
    });

    it("divi compat", async () => {
        await page.setJavaScriptEnabled(false);
        await ScriptRewriteDecorator.decorate({ page });

        // inject lazyload, then reload
        await page.goto(`http://localhost:${port}/jquery/page-divi-compat.html`);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });
        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay:1000};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.evaluateOnNewDocument(() => {
            window._captured = [];
            window.addEventListener("jquery", () => window._captured.push("jquery"));
            window.addEventListener("jquery-ready", () => window._captured.push("jquery-ready"));
            window.addEventListener("jquery-load", () => window._captured.push("jquery-load"));
        });
        // await page.goto(`data:text/html,${encodeURIComponent(rewrittenContent)}`);
        await page.setJavaScriptEnabled(true);
        await page.goto(`http://localhost:${port}/jquery/page-divi-compat.html`);

        await page.waitForFunction("window._captured.length > 0", { timeout: 3000 });
        const captured = await page.evaluate(() => window._captured);
        // order matches the page, not the event listeners above
        expect(captured).toEqual(["jquery", "jquery-ready", "jquery-load"]); 
    });

    it("infinite loop", async () => {
        await page.setJavaScriptEnabled(false);
        await ScriptRewriteDecorator.decorate({ page });

        // inject lazyload, then reload
        await page.goto(`http://localhost:${port}/jquery/page-infinite-loop.html`);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });
        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay:1000};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.evaluateOnNewDocument((EVENT_THE_END) => {
            window.addEventListener(EVENT_THE_END, () => {
                window.finished = true;
            });
        }, EVENT_THE_END);

        await page.setJavaScriptEnabled(true);
        await page.goto(`http://localhost:${port}/jquery/page-infinite-loop.html`);

        await page.waitForFunction("window.finished", { timeout: 3000 });

        const content = await page.content();
        const $ = cheerio.load(content);

        expect($("body").hasClass("wp-meteor")).toEqual(true);
    });
});