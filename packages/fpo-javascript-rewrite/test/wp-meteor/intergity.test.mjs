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

describe("integrity tests", () => {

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

    it("integrity preload", async () => {
        await ScriptRewriteDecorator.decorate({ page });
        await page.setJavaScriptEnabled(false);
        await page.goto(`http://localhost:${port}/integrity/page.html`);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async url => url });

        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 0, preload: true};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });

        const messages = [];
        page.on("console", async msg => {
            if (msg.type() === "error") {
                if (msg.text().includes("404 (Not Found)")) {
                    return;
                }
                messages.push(msg.text());
            }
        });
        await page.setJavaScriptEnabled(true);
        await page.goto(`http://localhost:${port}/integrity/page.html`);
        await new Promise(resolve => setTimeout(resolve, 1000));

        await page.waitForFunction(() => window.previous, { timeout: 2000 });
        const [previous] = await page.evaluate(() => [window.previous]);
        expect(previous).toEqual("previous");
        expect(messages).toEqual([]);

        const content = await page.content();
        const $ = cheerio.load(content);

        const links = $("link");
        expect(links.length).toEqual(1);
        expect(links[0].attribs["integrity"]).toEqual("sha384-QxhgE5LwEFRVgBPX0k9STZwy4+ooHDid4CdcWz/4aya7pYxAq+G9gAI6TvGYUg43");
        // Second script is not preloaded, because it is async, 
        // and thus, not needed for the initial page load.
        // expect(links[1].attribs["integrity"]).toEqual("sha384-A33VbbmKfKtWeoBG6464XffRMq9IVUcr68c/K+eWWqRrtR9fpKrm7sR6wVJsJp5v");

        const scripts = $("script");
        expect(scripts[1].attribs["integrity"]).toEqual("sha384-QxhgE5LwEFRVgBPX0k9STZwy4+ooHDid4CdcWz/4aya7pYxAq+G9gAI6TvGYUg43");
        expect(scripts[3].attribs["integrity"]).toEqual("sha384-A33VbbmKfKtWeoBG6464XffRMq9IVUcr68c/K+eWWqRrtR9fpKrm7sR6wVJsJp5v");
    });
});