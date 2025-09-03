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
import {
    EVENT_THE_END,
    EVENT_CSS_LOADED,
} from "@aguidrevitch/fpo-inpage-events";

const es6code = await build({
    define: {
        "process.env.DEBUG": "true",
        "process.env.SPO": "true",
    },
    minify: false,
    sourcemap: false,
    write: false
});

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe(`testing that "${EVENT_THE_END}" event gets fired`, () => {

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
            ],
            devtools: false,
            headless: true,
            ignoreHTTPSErrors: true,
            slowMo: 0
        });
    });

    beforeEach(async () => {
        page = await browser.newPage({ waitUntil: "load" });
        await DebugDecorator.decorate({ page });
        cacheDecorator = new CacheDecorator({ headers: { "user-agent": "Mozilla/5.0" } });
        await cacheDecorator.decorate({ page });
    });

    afterEach(async () => {
        await page.close();
    });

    afterAll(async () => {
        server.closeAllConnections();
        server.close();
        // await browser.close();
        await browser.process().kill();
    });

    it(`#3 should fire "${EVENT_THE_END}" event on document when done`, async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/shadow-root/page.html`);
        await page.setJavaScriptEnabled(true);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay:0};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        await page.goto(`http://localhost:${port}/shadow-root/page.html`);

        const promise = page.evaluate(({ EVENT_CSS_LOADED, EVENT_THE_END }) => {
            return new Promise(resolve => addEventListener(EVENT_THE_END, () => resolve(EVENT_CSS_LOADED)));
        }, { EVENT_CSS_LOADED, EVENT_THE_END });
        page.evaluate((EVENT_CSS_LOADED) => dispatchEvent(new CustomEvent(EVENT_CSS_LOADED)), EVENT_CSS_LOADED);
        const result = await promise;
        expect(result).toEqual(EVENT_CSS_LOADED);
    });

});