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
import * as cheerio from "cheerio";
import { generators } from "@aguidrevitch/fpo-url-generator-shortpixel";

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("gdpr exclusion tests", () => {

    // jest.useFakeTimers()
    const generateScriptCDNUrl = generators({ 
        cacheDecorator: { 
            crc16: async () => 1
        },
        cdnURL: "https://localhost/j"
    }).js;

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

    it("exclude gdpr 1", async () => {
        await page.goto("data:text/html,<script src=\"https://code.jquery.com/jquery-3.7.0.js\"></script> \
        <script src=\"/wp-content/plugins/gdpr-cookie-compliance/dist/scripts/main.min.js\"></script><script></script>");
        await ScriptRewrite.rewrite({ page, settings: { rdelay: 86400000, excludeGDPR: true }, generateScriptCDNUrl });

        const content = await page.content();
        const $ = cheerio.load(content);

        expect($($("script")[0]).attr("src")).toEqual("https://code.jquery.com/jquery-3.7.0.js");
        expect($($("script")[0]).attr("data-wpmeteor-src")).toBeUndefined();
        expect($($("script")[1]).attr("src")).toEqual("/wp-content/plugins/gdpr-cookie-compliance/dist/scripts/main.min.js");
        expect($($("script")[1]).attr("data-wpmeteor-src")).toBeUndefined();
        expect($($("script")[2]).attr("type")).toEqual("javascript/blocked");
    });

    it("exclude gdpr 2", async () => {
        await page.goto("data:text/html,<script src=\"https://code.jquery.com/jquery-3.7.0.js\"></script> \
        <script src=\"https://cdn.cookielaw.org/consent/xxxx-test/OtAutoBlock.js\" ></script> \
        <script src=\"https://cdn.cookielaw.org/scripttemplates/otSDKStub.js\" charset=\"UTF-8\" data-domain-script=\"xxxx-test\" ></script> \
        <script></script>");
        await ScriptRewrite.rewrite({ page, settings: { rdelay: 86400000, excludeGDPR: true }, generateScriptCDNUrl });

        const content = await page.content();
        const $ = cheerio.load(content);

        expect($($("script")[0]).attr("data-wpmeteor-src")).toEqual("https://code.jquery.com/jquery-3.7.0.js");
        expect($($("script")[0]).attr("src")).toBeUndefined();
        expect($($("script")[1]).attr("src")).toEqual("https://cdn.cookielaw.org/consent/xxxx-test/OtAutoBlock.js");
        expect($($("script")[1]).attr("data-wpmeteor-src")).toBeUndefined();
        expect($($("script")[2]).attr("src")).toEqual("https://cdn.cookielaw.org/scripttemplates/otSDKStub.js");
        expect($($("script")[2]).attr("data-wpmeteor-src")).toBeUndefined();
        expect($($("script")[3]).attr("type")).toEqual("javascript/blocked");
    });

    it("exclude gdpr should be set to false if rdelay is 0", async () => {
        await page.goto("data:text/html,<script src=\"https://code.jquery.com/jquery-3.7.0.js\"></script> \
        <script src=\"https://cdn.cookielaw.org/consent/xxxx-test/OtAutoBlock.js\" ></script> \
        <script src=\"https://cdn.cookielaw.org/scripttemplates/otSDKStub.js\" charset=\"UTF-8\" data-domain-script=\"xxxx-test\" ></script> \
        <script></script>");
        await ScriptRewrite.rewrite({ page, settings: { rdelay: 0, excludeGDPR: true }, generateScriptCDNUrl });

        const content = await page.content();
        const $ = cheerio.load(content);

        expect($($("script")[0]).attr("data-wpmeteor-src")).toEqual("https://code.jquery.com/jquery-3.7.0.js");
        expect($($("script")[0]).attr("src")).toBeUndefined();
        expect($($("script")[1]).attr("data-wpmeteor-src")).toEqual("https://cdn.cookielaw.org/scripttemplates/otSDKStub.js");
        expect($($("script")[1]).attr("src")).toBeUndefined();
        expect($($("script")[1]).attr("type")).toEqual("javascript/blocked");
        expect($($("script")[2]).attr("type")).toEqual("javascript/blocked");
    });

    it("exclude gdpr complianz", async () => {
        await page.goto("data:text/html,<body><script id=\"cmplz-cookiebanner-js-extra\">\
        var complianz = {\"prefix\":\"cmplz_\",\"user_banner_id\":\"1\",\"set_cookies\":[],\"clean_cookies\":\"\",\"aria_label\":\"Click to accept {category} cookies and enable this content\"};\
        </script>\
        <script defer src=\"https://ellasorthodoxia.gr/wp-content/plugins/complianz-gdpr/cookiebanner/js/complianz.min.js?ver=1712111893\" id=\"cmplz-cookiebanner-js\"></script>\
        </body>");
        await ScriptRewrite.rewrite({ page, settings: { rdelay: 86400000, excludeGDPR: true }, generateScriptCDNUrl });

        const content = await page.content();
        const $ = cheerio.load(content);

        expect($($("script")[0]).attr("src")).toBeUndefined();
        expect($($("script")[0]).attr("type")).toBeUndefined();
        expect($($("script")[0]).html()).toMatch(/var complianz/);
        expect($($("script")[1]).attr("src")).toEqual("https://ellasorthodoxia.gr/wp-content/plugins/complianz-gdpr/cookiebanner/js/complianz.min.js?ver=1712111893");
        expect($($("script")[1]).attr("data-wpmeteor-src")).toBeUndefined();
        expect($($("script")[1]).attr("type")).toBeUndefined();
    });

});
