import { beforeAll, beforeEach, afterAll, afterEach, describe, expect, it } from "@jest/globals";
import * as puppeteer from "puppeteer";
// import { ScriptRewrite, ScriptRewriteDecorator } from "../../src/index.mjs";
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

describe("interaction happens early", () => {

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
        await page.close();
        // await new Promise(resolve => setTimeout(resolve, 1000));
    });

    afterAll(async () => {
        server.closeAllConnections();
        server.close();
        // await browser.close();
        await browser.process().kill();
    });

    it("#1 interaction happens early", async () => {
        // this test tests the following scenario
        // 1. domcontent loaded 
        // 2. click on a link
        // 3. window load event, because /img/slow.jpg was delayed
        // 4. the end
        // 5. navigation to about:blank still happens      
        
        await page.goto(`http://localhost:${port}/interaction-happens-early/page.html`);
        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 86400000};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });
        await cacheDecorator.remove({ method: "GET", url: `http://localhost:${port}/js/slow.js` });
        await cacheDecorator.remove({ method: "GET", url: `http://localhost:${port}/img/slow.jpg` });

        // delays["/js/slow.js"] = 3000;
        delays["/img/slow.jpg"] = 1000;
        await page.goto(`http://localhost:${port}/interaction-happens-early/page.html`, { waitUntil: "domcontentloaded" });
        await page.click("a");
        await page.waitForNavigation({ waitUntil: "load" });
        expect(page.url()).toBe(`http://localhost:${port}/interaction-happens-early/page.html#anchor`);

    });

    it("#2 interaction happens early", async () => {
        // this test tests the following scenario
        // 1. domcontent loaded 
        // 2. click on a link
        // 3. window load event, because slow.jpg was delayed
        // 4. /js/slow.js loads
        // 5. the end 
        // 6. navigation to about:blank         
        await page.goto(`http://localhost:${port}/interaction-happens-early/page-2.html`);
        await page.evaluate((code) => {
            const script = document.createElement("script");
            script.textContent += "var _wpmeteor={rdelay: 86400000};";
            script.textContent += code;
            document.head.prepend(script);
        }, es6code.outputFiles[0].text);
        await cacheDecorator.commit({ page });
        await cacheDecorator.remove({ method: "GET", url: `http://localhost:${port}/js/slow.js` });
        await cacheDecorator.remove({ method: "GET", url: `http://localhost:${port}/img/slow.jpg` });

        delays["/js/slow.js"] = 1000;
        delays["/img/slow.jpg"] = 2000;
        await page.goto(`http://localhost:${port}/interaction-happens-early/page-2.html`, { waitUntil: "domcontentloaded" });
        await page.click("a");
        await page.waitForNavigation({ waitUntil: "load" });
        expect(page.url()).toBe(`http://localhost:${port}/interaction-happens-early/page-2.html#anchor`);
    });

});