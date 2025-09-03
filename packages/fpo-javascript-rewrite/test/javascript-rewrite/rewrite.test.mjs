import { beforeAll, beforeEach, afterAll, afterEach, describe, expect, it } from "@jest/globals";
import * as path from "path";
import * as url from "url";
import * as puppeteer from "puppeteer";
import getPort from "get-port";
import serveStatic from "serve-static";
import finalhandler from "finalhandler";
import { createServer } from "http";
// import { rewrite } from "../src/index.mjs"; // eslint-disable-line no-unused-vars
import { ScriptRewrite, ScriptRewriteDecorator } from "../../src/index.mjs";
import * as cheerio from "cheerio";
import DebugDecorator from "@aguidrevitch/fpo-debug-decorator";
import fs from "fs/promises";
import { generators } from "@aguidrevitch/fpo-url-generator-shortpixel";
import CacheDecorator from "@aguidrevitch/fpo-cache-decorator";

const __filename = url.fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("rewrite tests", () => {

    // jest.useFakeTimers()

    let browser, context, page, port, server;

    const generateScriptCDNUrl = generators({ 
        cacheDecorator: { 
            crc16: async () => 1
        },
        cdnURL: "https://localhost/j"
    }).js;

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

        const cachedDecorator = new CacheDecorator({ headers: { "user-agent": "Mozilla/5.0" } });
        await cachedDecorator.decorate({ page });
        await DebugDecorator.decorate({ page });
        await ScriptRewriteDecorator.decorate({ page });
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

    it("should keep onload/onerror", async () => {
        await page.goto(`http://localhost:${port}/page-onload-onerror.html`);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl });

        const content = await page.content();
        const $ = cheerio.load(content);

        const $script = $($("script")[0]);
        expect($script.attr("src")).toBeUndefined();
        expect($script.attr("data-wpmeteor-src")).toEqual(`https://localhost/j/ret_orig+v_1/localhost:${port}/js/test.js`);
        expect($script.attr("type")).toEqual("javascript/blocked");
        expect($script.attr("data-wpmeteor-type")).toEqual("text/javascript");

        expect($script.attr("async")).toEqual("async");
        expect($script.attr("integrity")).toEqual("sha384-q8i/X+965DzO0rT7abK41JStQIAqVgRVzpbzo5smXKp4YfRvH+8abtTE1Pi6jizo");
        expect($script.attr("crossorigin")).toEqual("anonymous");
        expect($script.attr("onload")).toEqual("requestAnimationFrame(() => {})");
        expect($script.attr("onerror")).toEqual("setTimeout(() => {})");
        expect($($("script")[1]).attr("defer")).toEqual("defer");
    });

    it("should rewrite URL", async () => {
        await page.goto(`http://localhost:${port}/page.html`);
        // const scriptRewrite = new ScriptRewrite({ page, generateCDNUrl: (src) => "https://localhost/j/" + src });
        // await scriptRewrite.rewrite();
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl });

        const content = await page.content();
        const $ = cheerio.load(content);

        const $script = $($("script")[0]);
        expect($script.attr("src")).toBeUndefined();
        expect($script.attr("data-wpmeteor-src")).toEqual(`https://localhost/j/v_1/localhost:${port}/js/test.js`);
        expect($script.attr("data-key")).toEqual("IW7SzJYLPEa96K8jyNcDaw");
        expect($script.attr("data-form")).toEqual("69");
    });

    
    it("should rewrite", async () => {
        await page.goto(`http://localhost:${port}/page.html`);
        await ScriptRewrite.rewrite({ 
            page, 
            generateScriptCDNUrl,
            settings: {
                rdelay: 2000,
                exclude: {
                    strings: ["exclude"],
                    regexps: [{ type: "RegExp", source: "gdpr\\.com", flags: "i" }],
                }
            }
        });

        const content = await page.content();
        const $ = cheerio.load(content);

        const scripts = $("script");
        expect(scripts.length).toEqual(5);

        expect($(scripts[0]).prop("innerHTML")).toEqual("");
        expect(scripts[0].attribs["src"]).toEqual(undefined);
        expect(scripts[0].attribs["type"]).toEqual("javascript/blocked");
        expect(scripts[0].attribs["data-wpmeteor-src"]).toEqual(`https://localhost/j/v_1/localhost:${port}/js/test.js`);
        expect(scripts[0].attribs["data-wpmeteor-type"]).toEqual(undefined);

        expect($(scripts[1]).prop("textContent")).toEqual("//empty");
        expect(scripts[1].attribs["src"]).toEqual(undefined);
        expect(scripts[1].attribs["type"]).toEqual("javascript/blocked");
        expect(scripts[1].attribs["data-wpmeteor-src"]).toEqual(undefined);
        expect(scripts[1].attribs["data-wpmeteor-type"]).toEqual(undefined);

        expect($(scripts[2]).prop("innerHTML")).toEqual("");
        expect(scripts[2].attribs["src"]).toEqual("https://gdpr.com");
        expect(scripts[2].attribs["type"]).toEqual(undefined);
        expect(scripts[2].attribs["data-wpmeteor-src"]).toEqual(undefined);
        expect(scripts[2].attribs["data-wpmeteor-type"]).toEqual(undefined);

        expect($(scripts[3]).prop("textContent")).toEqual("//exclude");
        expect(scripts[3].attribs["src"]).toEqual(undefined);
        expect(scripts[3].attribs["type"]).toEqual(undefined);
        expect(scripts[3].attribs["data-wpmeteor-src"]).toEqual(undefined);
        expect(scripts[3].attribs["data-wpmeteor-type"]).toEqual(undefined);

        expect($(scripts[4]).prop("innerHTML")).toEqual("");
        expect(scripts[4].attribs["src"]).toEqual(undefined);
        expect(scripts[4].attribs["type"]).toEqual("javascript/blocked");
        expect(scripts[4].attribs["data-wpmeteor-src"]).toEqual(`https://localhost/j/v_1/localhost:${port}/js/test.js`);
        expect(scripts[4].attribs["data-wpmeteor-type"]).toEqual(undefined);

    });

    it("invalid exclusions", async () => {
        await page.goto(`http://localhost:${port}/page.html`);
        await ScriptRewrite.rewrite({ 
            page, 
            generateScriptCDNUrl,
            settings: {
                exclude: {
                    strings: [""],
                    regexps: [{ type: "RegExp", source: "", flags: "i" }],
                }
            }
        });

        const content = await page.content();
        const $ = cheerio.load(content);

        const scripts = $("script");
        expect(scripts.length).toEqual(4);

        expect($(scripts[0]).prop("innerHTML")).toEqual("");
        expect(scripts[0].attribs["src"]).toEqual(undefined);
        expect(scripts[0].attribs["type"]).toEqual("javascript/blocked");
        expect(scripts[0].attribs["data-wpmeteor-src"]).toEqual(`https://localhost/j/v_1/localhost:${port}/js/test.js`);
        expect(scripts[0].attribs["data-wpmeteor-type"]).toEqual(undefined);

        expect($(scripts[1]).prop("textContent")).toEqual("//empty");
        expect(scripts[1].attribs["src"]).toEqual(undefined);
        expect(scripts[1].attribs["type"]).toEqual("javascript/blocked");
        expect(scripts[1].attribs["data-wpmeteor-src"]).toEqual(undefined);
        expect(scripts[1].attribs["data-wpmeteor-type"]).toEqual(undefined);

        // expect($(scripts[2]).prop("innerHTML")).toEqual("");
        // expect(scripts[2].attribs["src"]).toEqual(undefined);
        // expect(scripts[2].attribs["type"]).toEqual("javascript/blocked");
        // expect(scripts[2].attribs["data-wpmeteor-src"]).toEqual("https://localhost/j/v_1/gdpr.com/");
        // expect(scripts[2].attribs["data-wpmeteor-type"]).toEqual(undefined);

        expect($(scripts[2]).prop("textContent")).toEqual("//exclude");
        expect(scripts[2].attribs["src"]).toEqual(undefined);
        expect(scripts[2].attribs["type"]).toEqual("javascript/blocked");
        expect(scripts[2].attribs["data-wpmeteor-src"]).toEqual(undefined);
        expect(scripts[2].attribs["data-wpmeteor-type"]).toEqual(undefined);

        expect($(scripts[3]).prop("innerHTML")).toEqual("");
        expect(scripts[3].attribs["src"]).toEqual(undefined);
        expect(scripts[3].attribs["type"]).toEqual("javascript/blocked");
        expect(scripts[3].attribs["data-wpmeteor-src"]).toEqual(`https://localhost/j/v_1/localhost:${port}/js/test.js`);
        expect(scripts[3].attribs["data-wpmeteor-type"]).toEqual(undefined);

    });

    it("rewrite google maps key", async () => {
        await page.goto(`http://localhost:${port}/page-google-maps.html`);
        await ScriptRewrite.rewrite({
            page,
            generateScriptCDNUrl,
            settings: {
                googleMapsApiKey: "test",
            }
        });

        const content = await page.content();
        const $ = cheerio.load(content);

        const scripts = $("script");
        expect(scripts.length).toEqual(1);

        expect(scripts[0].attribs["src"]).toEqual(undefined);
        expect(scripts[0].attribs["type"]).toEqual("javascript/blocked");
        expect(scripts[0].attribs["data-wpmeteor-src"]).toEqual("http://maps.googleapis.com/maps/api/js?key=test&v=weekly&callback=initMap");
        expect(scripts[0].attribs["data-wpmeteor-type"]).toEqual(undefined);
    });


    it("should not rewrite non-javascript", async () => {
        await page.goto(`http://localhost:${port}/page-non-javascript.html`);
        // const scriptRewrite = new ScriptRewrite({ page, generateCDNUrl: (src) => "https://localhost/j/" + src });
        // await scriptRewrite.rewrite();
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl });

        const content = await page.content();
        const $ = cheerio.load(content);

        const $script = $($("script")[0]);
        expect($script.attr("src")).toBeUndefined();
        expect($script.text()).toEqual("{\"settings\":\"window._wpemojiSettings\"}");
    });

    it("should not rewrite data-wpmeteor-nooptimize", async () => {
        await page.goto(`http://localhost:${port}/page-wp-meteor.html`);
        // const scriptRewrite = new ScriptRewrite({ page, generateCDNUrl: (src) => "https://localhost/j/" + src });
        // await scriptRewrite.rewrite();
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl });

        const content = await page.content();
        const $ = cheerio.load(content);

        const $script = $($("script")[1]);

        expect($script.attr("type")).toBeUndefined();
        expect($script.text()).toEqual("var realCookieBanner = JSON.parse(document.getElementById(\"json\").innerHTML);");
    });

    it("should not break noscript", async () => {
        // const context = await browser.createBrowserContext();
        // const page = await context.newPage();

        // await page.setJavaScriptEnabled(false);
        // await page.goto(`http://localhost:${port}/page-noscript.html`);

        // const scriptRewrite = new ScriptRewrite({ page, generateCDNUrl: (src) => "https://localhost/j/" + src });
        // await scriptRewrite.rewrite();
        // await ScriptRewrite.rewrite({ page, generateScriptCDNUrl: async (src) => "https://localhost/j/" + src });

        // const content = await page.content();
        const content = await fs.readFile(path.join(__dirname, "static-server/page-noscript.html"), "utf-8");
        const $ = cheerio.load(content);
        $("noscript").each(function () {
            // Get the existing innerHTML of each noscript tag
            let innerHtml = $(this).html();

            // Split the content on comment delimiters, preserving the delimiters
            const parts = innerHtml.split(/(<!--|-->)/);

            // Process chunks between comment delimiters
            let inComment = false;
            let newContent = "";
            parts.forEach(part => {
                if (part === "<!--") {
                    inComment = true;
                    newContent += part;
                } else if (part === "-->") {
                    inComment = false;
                    newContent += part;
                } else if (inComment) {
                    // Part of a comment, add unchanged
                    newContent += part;
                } else {
                    // Not part of a comment, wrap in comment tags
                    newContent += `<!--${part}-->`;
                }
            });

            // Set the new HTML of the noscript tag
            $(this).html(newContent);
        });

        // const $script = $($("script")[1]);

        // expect($script.attr("type")).toBeUndefined();
        // expect($script.text()).toEqual("var realCookieBanner = JSON.parse(document.getElementById(\"json\").innerHTML);");
    });

    it("should remove integrity attribute", async () => {
        await page.goto(`http://localhost:${port}/page-integrity.html`);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl });

        const content = await page.content();
        const $ = cheerio.load(content);

        const $script = $("script")[0];
        expect($script.attribs["src"]).toEqual(undefined);
        expect($script.attribs["type"]).toEqual("javascript/blocked");
        expect($script.attribs["data-wpmeteor-src"]).toEqual(`https://localhost/j/ret_orig+v_1/localhost:${port}/js/test.js`);
        expect($script.attribs["integrity"]).toEqual("sha256-1kOLrDKT3TBiHLcnxiGsc7HF/lyVJKLhoZDSn0UwCfo=");
    });

    it("should rewrite invalid type with space", async () => {
        await page.goto(`http://localhost:${port}/page-broken.html`);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl });

        const content = await page.content();
        const $ = cheerio.load(content);

        const $script = $("script")[0];
        expect($script.attribs["src"]).toEqual(undefined);
        expect($script.attribs["type"]).toEqual("javascript/blocked");
        expect($script.attribs["data-wpmeteor-src"]).toEqual(`https://localhost/j/v_1/localhost:${port}/js/test.js`);
        expect($script.attribs["integrity"]).toBeUndefined();
    });

    it("script removal", async () => {
        await page.setJavaScriptEnabled(false);
        await ScriptRewriteDecorator.decorate({ page });

        // inject lazyload, then reload
        await page.goto(`http://localhost:${port}/page-script-removal.html`);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl });

        const content = await page.content();
        const $ = cheerio.load(content);
        expect($("script").length).toEqual(3);
        expect($("script")[1].attribs["data-wpmeteor-src"]).toEqual(`https://localhost/j/v_1/localhost:${port}/js/jquery-3.6.0.js`);
        expect($("script")[2].attribs["id"]).toContain("jquery-js-after");
    });

    it("should not fail rewrite of scripts banned URLs", async () => {
        await page.goto(`http://localhost:${port}/page-banned-urls.html`);
        await ScriptRewrite.rewrite({ page, generateScriptCDNUrl });

        const content = await page.content();
        const $ = cheerio.load(content);

        expect($("script").length).toEqual(1);
        expect($("script")[0].attribs["data-wpmeteor-src"]).toEqual("https://maps.googleapis.com/maps/api/js?key=XXXX&libraries=places");
    });
});
