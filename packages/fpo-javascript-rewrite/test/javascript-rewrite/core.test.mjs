import { beforeAll, beforeEach, afterAll, afterEach, describe, expect, it } from "@jest/globals";
import * as path from "path";
import * as url from "url";
import * as puppeteer from "puppeteer";
import getPort from "get-port";
import serveStatic from "serve-static";
import finalhandler from "finalhandler";
import { createServer } from "http";
import { ScriptRewrite, ScriptRewriteDecorator } from "../../src/index.mjs";
import { CacheDecorator } from "@aguidrevitch/fpo-cache-decorator";
import DebugDecorator from "@aguidrevitch/fpo-debug-decorator";

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("core tests", () => {

    let browser, context, page, port, server, cacheDecorator;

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
        context = await browser.createBrowserContext();
        page = await context.newPage();

        await DebugDecorator.decorate({ page });
        await ScriptRewriteDecorator.decorate({ page });

        cacheDecorator = new CacheDecorator({ headers: { "user-agent": "Mozilla/5.0" } });
        await cacheDecorator.decorate({ page });
    });

    afterEach(async () => {
        // await page.close();
    });

    afterAll(async () => {
        // await browser.close();
        await browser.process().kill();
        server.closeAllConnections();
        server.close();
    });

    it("should detect mutations in the viewport", async () => {
        await page.goto(`http://localhost:${port}/page-mutations-in-viewport.html`);
        await ScriptRewriteDecorator.injectScripts({ page });
        await cacheDecorator.commit({ page });

        await page.goto(`http://localhost:${port}/page-mutations-in-viewport.html`);
        const instance = new ScriptRewrite({ page, viewport: { width: 800, height: 600, deviceScaleFactor: 1 }, media: "screen" });
        await instance.collect();
        expect(await ScriptRewrite.hasMutationsInViewport({ instances: [instance] })).toEqual(false);

        await page.evaluate(() => {
            document.querySelector("#out-of-viewport").appendChild(document.createElement("div"));
        });
        await instance.collect();
        expect(await ScriptRewrite.hasMutationsInViewport({ instances: [instance] })).toEqual(false);

        await page.evaluate(() => {
            document.querySelector("#in-viewport").appendChild(document.createElement("div"));
        });
        await instance.collect();
        expect(await ScriptRewrite.hasMutationsInViewport({ instances: [instance] })).toEqual(true);
    });

    it("should detect node removals", async () => {
        await page.goto(`http://localhost:${port}/page-mutations-in-viewport.html`);
        await ScriptRewriteDecorator.injectScripts({ page });
        await cacheDecorator.commit({ page });

        await page.goto(`http://localhost:${port}/page-mutations-in-viewport.html`);
        const instance = new ScriptRewrite({ page, viewport: { width: 800, height: 600, deviceScaleFactor: 1 }, media: "screen" });

        await page.evaluate(() => {
            document.querySelector("#to-remove2").remove();
        });
        await instance.collect();
        expect(await ScriptRewrite.hasMutationsInViewport({ instances: [instance] })).toEqual(false);

        await page.evaluate(() => {
            document.querySelector("#to-remove").remove();
        });
        await instance.collect();
        expect(await ScriptRewrite.hasMutationsInViewport({ instances: [instance] })).toEqual(true);
    });

    it("should ignore style insertions", async () => {
        await page.goto(`http://localhost:${port}/page-mutations-in-viewport.html`);
        await ScriptRewriteDecorator.injectScripts({ page });
        await cacheDecorator.commit({ page });

        await page.goto(`http://localhost:${port}/page-mutations-in-viewport.html`);
        const instance = new ScriptRewrite({ page, viewport: { width: 800, height: 600, deviceScaleFactor: 1 }, media: "screen" });

        await page.evaluate(() => {
            document.querySelector("#in-viewport").appendChild(document.createElement("style"));
            document.head.appendChild(document.createElement("meta"));
        });
        await page.evaluate(() => {
            document.querySelector("#in-viewport style").remove();
            // document.head.appendChild(document.createElement("meta"));
        });
        await instance.collect();
        expect(await ScriptRewrite.hasMutationsInViewport({ instances: [instance] })).toEqual(false);
    });
});
