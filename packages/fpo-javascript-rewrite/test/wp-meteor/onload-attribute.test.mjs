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

describe("script onload", () => {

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
                if (req.url === "/js/fourofour.js") {
                    res.writeHead(403);
                    res.end();
                    return;
                }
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

    it("test that onload and onerror attributes work after rewrite", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/onload-attribute/page.html`);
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
            window.loaded = [];
            window.load = (name, eventMatchesElement) => {
                console.log(`window.load("${name}", ${eventMatchesElement})`);
                window.loaded.push([name, eventMatchesElement]);
            };
            console.log("defining window.load", window.load);
        });

        // to make order predictable
        delays["/js/slow.js"] = 500;
        delays["/js/window.func3.js"] = 0;
        delays["/js/window.func.js"] = 200;
        delays["/js/enot.js"] = 300;
        delays["/js/window.func2.js"] = 500;

        await page.goto(`http://localhost:${port}/onload-attribute/page.html`);
        
        // try {
        await page.waitForFunction(() => window.loaded.length === 6, { timeout: 3000 });
        const result = await page.evaluate(() => window.loaded);

        // old list
        // expect(result).toEqual([
        //     ["slow", true],
        //     ["fourofour", true],
        //     ["window.func3", true],
        //     ["window.func", true],
        //     ["window.func2", true],
        //     ["enot", true],
        //     ["body", true],
        // ]);

        // new list, which relies on the dynamically 
        // injected scripts to be treated as async
        expect(result).toEqual([
            // ["slow", true], // <-- sync, but it is empty script now, so it won't trigger onerror
            ["body", true], // <-- sync
            ["fourofour", true], // <-- sync
            ["window.func3", true], // sync, loaded first by the wp-meteor 

            ["window.func", true], // <-- async
            ["enot", true], // <-- async
            ["window.func2", true], // <-- async
        ]);
        // await new Promise(resolve => setTimeout(resolve, 1000));
        // } catch {
        //     const result = await page.evaluate(() => window.loaded);
        //     console.log(result);
        // }
    });

});