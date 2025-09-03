/* global scriptRewrite */
import { Page } from "puppeteer";
import EventEmitter from "node:events";
const AsyncFunction = Object.getPrototypeOf(async function () { }).constructor;
import {
    lazyload,
    wpMeteor,
    wpMeteorStub,
    ieRedirect
} from "./code.mjs";

export default class ScriptRewrite extends EventEmitter {
    /**
     * @param {Page} page
     * @returns 
     */
    page;
    viewport;
    media;
    #collected;
    constructor({ page, viewport, media }) {
        super();

        if (!(page instanceof Page)) {
            throw new Error("page is not a puppeteer page");
        }
        if (typeof viewport !== "object") {
            throw new Error("viewport is not an object");
        }
        if (typeof viewport.width !== "number") {
            throw new Error("viewport.width is not a number");
        }
        if (typeof viewport.height !== "number") {
            throw new Error("viewport.height is not a number");
        }
        if (typeof viewport.deviceScaleFactor !== "number") {
            throw new Error("viewport.deviceScaleFactor is not a number");
        }
        if (typeof media !== "string") {
            throw new Error("invalid media");
        }
        this.page = page;
        this.viewport = viewport;
        this.media = media;
    }
    async collect() {
        // do nothing
        const { hasMutationsInViewport } = await this.page.evaluate(() => scriptRewrite.collect());
        this.#collected = { hasMutationsInViewport };
    }
    get selectors() {
        return [];
    }
    setSelectorsFromMap({ map }) { // eslint-disable-line no-unused-vars
        // do nothing
    }
    get hasMutationsInViewport() {
        return this.#collected.hasMutationsInViewport;
    }
    static async hasMutationsInViewport({ instances }) {
        return instances.some(instance => instance.hasMutationsInViewport);
    }
    /**
     * @typedef {Object} RewriteArguments
     * @param {Page} page
     */
    /**
     * @param {RewriteArguments} args
     * @returns {Promise}
     */
    static async rewrite({ page, settings, generateScriptCDNUrl }) {
        if (!(page instanceof Page)) {
            throw new Error("page is not a puppeteer page");
        }
        if (!(generateScriptCDNUrl instanceof AsyncFunction)) {
            throw new Error("generateScriptCDNUrl is not a function");
        }
        const exclude = (settings || {}).exclude || {};
        const eventHandlersRewrite = "eventHandlersRewrite" in (settings || {})
            ? settings.eventHandlersRewrite
            : true;
        const googleMapsApiKey = (settings || {}).googleMapsApiKey || null;
        const exclusions = [];

        // excludeGDPR is only allowed when rdelay is > 0
        // otherwise we want it to be loaded in normal order. 
        // Complianz causes FOUC if rdelay == 0 and excludeGDPR is true
        let excludeGDPR = false;

        if ("rdelay" in (settings || {}) && settings.rdelay > 0) {

            if (exclude.strings && Array.isArray(exclude.strings) && exclude.strings.every(s => typeof s === "string")) {
                exclusions.push(...exclude.strings);
            } else if (exclude.strings) {
                throw new Error("exclude.strings is not an array");
            }

            if (exclude.regexps && Array.isArray(exclude.regexps) && exclude.regexps.every(r => typeof r === "object" && r.type === "RegExp")) {
                exclusions.push(...exclude.regexps);
            } else if (exclude.regexps) {
                throw new Error("exclude.regexps is not an array");
            }

            excludeGDPR = "excludeGDPR" in (settings || {}) ? settings.excludeGDPR : false;
        }

        await page.exposeFunction("generateScriptCDNUrl", generateScriptCDNUrl);
        return page.evaluate(args => scriptRewrite.rewrite(args), {
            exclusions,
            excludeGDPR,
            googleMapsApiKey,
            eventHandlersRewrite
        });
    }
    static async injectWpMeteor({ page, rdelay, enabled }) {
        if (!(page instanceof Page)) {
            throw new Error("page is not a puppeteer page");
        }
        //default rdelay is 0
        const wpmeteorSettings = {
            "rdelay": 0,
            "preload": true
        };
        //applying rdelay from request
        if (rdelay != undefined && rdelay) {
            wpmeteorSettings.rdelay = rdelay;
        }
        const wpmeteorSettingsScript = "var _wpmeteor=" + JSON.stringify(wpmeteorSettings) + ";";
        return page.evaluate((scripts, wpmeteorSettings, enabled = true) => {
            //browser context
            let commentNode;
            function findComments(root, searchScript) {
                const walker = document.createTreeWalker(
                    root,
                    NodeFilter.SHOW_ALL, // Filter to show all nodes
                    null, // No custom filter
                    false
                );
                let commentOpened = false;
                let currentNode = walker.currentNode;
                while (currentNode) {
                    //checking if current node is comment(type=8) and if it match "if [IE]"
                    if (currentNode.nodeType == 8 && currentNode.data.match(/if\s+?\[/)) {
                        //setting comment opened flag to true
                        commentOpened = true;
                        //saving comment node
                        commentNode = currentNode;
                    } else if (currentNode.nodeType == 8 && currentNode.data.match(/endif/)) { //checking if current node is comment and if it match "endif"
                        //setting comment opened flag to false
                        commentOpened = false;
                        //unsetting comment node
                        commentNode = null;
                    }
                    //checking if current node is script
                    if (currentNode.nodeType == 1 && currentNode.nodeName == "SCRIPT") {
                        //checking if current script node matches first script node and if this node is inside comment tag
                        if (commentOpened && currentNode == searchScript) {
                            return true;
                        }
                    }
                    currentNode = walker.nextNode();
                }
                return false;
            }
            //getting first script tag
            const documentScript = document.head.querySelector("script[type=\"javascript/blocked\"]");
            //checking if it is inside comment
            const commented = documentScript ? findComments(document.head, documentScript) : false;
            //setting element to first script tag
            // it should be used to insert wp-meteor script before this element
            // checking if first script is inside comment and if it is then setting element to comment tag
            const insertBeforeElement = commented 
                ? commentNode 
                : documentScript;

            //function that create script tags in browser context
            function createScript(id, data) {
                const script = document.createElement("script");
                script.setAttribute("data-cfasync", "false");
                script.id = id;
                script.textContent = data;
                return script;
            }
            const mainScript = enabled 
                ? createScript("fpo-main", scripts.wpMeteor)
                : createScript("fpo-main", scripts.wpMeteorStub);
            const settingsScript = createScript("fpo-settings", wpmeteorSettings);
            const lazyLoadScript = createScript("fpo-lazyload", scripts.lazyload);
            const ieRedirect = createScript("fpo-ie", scripts.ieRedirect);
            //if insertBeforeElement is set then inserting element before it, else inserting at the end of HEAD tag
            if (insertBeforeElement != undefined) {
                insertBeforeElement.parentNode.insertBefore(ieRedirect, insertBeforeElement);
                if (enabled) {
                    insertBeforeElement.parentNode.insertBefore(settingsScript, insertBeforeElement);
                }
                insertBeforeElement.parentNode.insertBefore(lazyLoadScript, insertBeforeElement);
                insertBeforeElement.parentNode.insertBefore(mainScript, insertBeforeElement);
            } else {
                // supposedly, when there is no script tag or elementAfterLastPreload in the document
                document.head.appendChild(ieRedirect);
                if (enabled) {
                    document.head.appendChild(settingsScript);
                }
                document.head.appendChild(lazyLoadScript);
                document.head.appendChild(mainScript);
            }
        }, {
            ieRedirect,
            lazyload,
            wpMeteor,
            wpMeteorStub,
        }, wpmeteorSettingsScript, enabled);
    }
}
