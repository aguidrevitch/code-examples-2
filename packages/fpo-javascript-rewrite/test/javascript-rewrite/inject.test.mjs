import { beforeAll, beforeEach, afterAll, afterEach, describe, expect, it } from "@jest/globals";
import * as path from "path";
import * as url from "url";
import * as puppeteer from "puppeteer";
import getPort from "get-port";
import serveStatic from "serve-static";
import finalhandler from "finalhandler";
import { createServer } from "http";
import { ScriptRewrite, ScriptRewriteDecorator } from "../../src/index.mjs";
import * as cheerio from "cheerio";
import DebugDecorator from "@aguidrevitch/fpo-debug-decorator";
import { EVENT_THE_END } from "@aguidrevitch/fpo-inpage-events";
import { generators } from "@aguidrevitch/fpo-url-generator-shortpixel";

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("inject tests", () => {

    // jest.useFakeTimers()
    const generateScriptCDNUrl = generators({ 
        cacheDecorator: { 
            crc16: async () => 1
        },
        cdnURL: "https://localhost/j"
    }).js;

    let browser, context, page, port, server;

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
            headless: "new",
            ignoreHTTPSErrors: true,
            slowMo: 0
        });
    });

    beforeEach(async () => {
        context = await browser.createBrowserContext();
        page = await context.newPage();

        await DebugDecorator.decorate({ page });
        await ScriptRewriteDecorator.decorate({ page });
    });

    afterEach(async () => {
    });

    afterAll(async () => {
        server.closeAllConnections();
        server.close();
    });

    it("should inject properly, default rdelay = 0", async () => {
        await page.goto(`http://localhost:${port}/page-inject.html`);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl });
        await ScriptRewrite.injectWpMeteor({ page });

        const content = await page.content();
        const $ = cheerio.load(content);

        // Recursive function to walk through the DOM
        function walkTheDOM(node, callback) {
            // Access the underlying nodes directly
            const children = node[0].children;
            if (children) {
                children.forEach(child => {
                    callback($(child)); // Wrap child with Cheerio for consistency
                    walkTheDOM($(child), callback);
                });
            }
        }
        let $commentTestPassed = true;
        let $commentStarted = false;
        // Recursive check
        walkTheDOM($("head"), (node) => {
            const nodeType = node[0].type;
            if (nodeType === "comment") {
                if (node[0].data.match(/if\s+?\[/)) {
                    $commentStarted = true;
                } else if (node[0].data.match(/endif/)) {
                    $commentStarted = false;
                }
                // console.log("Comment:", node[0].data.trim());
            }
            if (nodeType === "script") {
                if ($commentStarted && ["fpo-lazyload", "fpo-settings", "fpo-main"].includes(node[0].attribs.id)) {
                    $commentTestPassed = false;
                }
                // console.log("Script:", node[0].attribs.id);
            }
        });
        expect($commentTestPassed).toBeTruthy();

        const $script = $($("script")[0]);
        expect($script.html()).not.toContain("wpmeteordisable=1");
        expect($script.html()).toContain("fpodisable=1");

        const $script2 = $($("script")[1]);
        expect($script2.attr("id")).toEqual("fpo-settings");
        expect($script2.attr("src")).toBeUndefined();
        const rdelayMatch = /"rdelay":0/i;
        expect($script2.html().trim()).toMatch(rdelayMatch);

        const $script1 = $($("script")[2]);
        expect($script1.attr("id")).toEqual("fpo-lazyload");
        expect($script1.attr("src")).toBeUndefined();

        const $script3 = $($("script")[3]);
        expect($script3.attr("id")).toEqual("fpo-main");
        expect($script3.attr("src")).toBeUndefined();
    });

    it("should inject properly when no script tags present, default rdelay = 0", async () => {
        await page.goto(`http://localhost:${port}/page-inject-no-scripts.html`);
        await ScriptRewrite.injectWpMeteor({ page });

        const content = await page.content();
        const $ = cheerio.load(content);

        const $script = $($("script")[0]);
        expect($script.html()).not.toContain("wpmeteordisable=1");
        expect($script.html()).toContain("fpodisable=1");

        const $script2 = $($("script")[1]);
        expect($script2.attr("id")).toEqual("fpo-settings");
        expect($script2.attr("src")).toBeUndefined();
        const rdelayMatch = /"rdelay":0/i;
        expect($script2.html().trim()).toMatch(rdelayMatch);

        const $script1 = $($("script")[2]);
        expect($script1.attr("id")).toEqual("fpo-lazyload");
        expect($script1.attr("src")).toBeUndefined();

        const $script3 = $($("script")[3]);
        expect($script3.attr("id")).toEqual("fpo-main");
        expect($script3.attr("src")).toBeUndefined();
    });

    it("should inject properly, when enabled = false", async () => {
        await page.goto(`http://localhost:${port}/page-inject.html`);
        await ScriptRewrite.injectWpMeteor({ page, enabled: false });

        const content = await page.content();
        const $ = cheerio.load(content);

        const $script = $($("script")[0]);
        expect($script.html()).not.toContain("wpmeteordisable=1");
        expect($script.html()).toContain("fpodisable=1");

        const $script1 = $($("script")[1]);
        expect($script1.attr("id")).toEqual("fpo-lazyload");
        expect($script1.attr("src")).toBeUndefined();

        const $script2 = $($("script")[2]);
        expect($script2.attr("id")).toEqual("fpo-main");
        expect($script2.html()).toContain(EVENT_THE_END);

        const $script3 = $($("script")[3]);
        expect($script3.attr("id")).toEqual("general-script");
        expect($script3.attr("src")).toBeUndefined();

    });

});
