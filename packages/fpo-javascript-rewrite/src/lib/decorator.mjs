/* global scriptRewrite */
// import fs from "node:fs/promises";
import { Page } from "puppeteer";
import {
    EVENT_SCROLL_TO_REVEAL_ANIMATIONS,
} from "@aguidrevitch/fpo-inpage-events";
import { install } from "./code.mjs";

export default class ScriptRewriteDecorator {
    static async decorate({ page }) {
        if (!(page instanceof Page)) {
            throw new Error("page is not a puppeteer page");
        }
        await page.evaluateOnNewDocument(install);
    }
    static async injectScripts({ page }) {  
        if (!(page instanceof Page)) {
            throw new Error("page is not a puppeteer page");
        }
        // installing mutationobserver to watch for node changes
        // it inserts a script in the head, shifting all the nodes down
        // and breaking nth-* selectors
        // BUT!!!! it doesn't matter, as they were set before inserting this script
        await page.evaluate(install);
        await page.evaluate((EVENT_SCROLL_TO_REVEAL_ANIMATIONS) => {
            const script = document.createElement("script");
            script.textContent = "(" + scriptRewrite.watch + ")(" + EVENT_SCROLL_TO_REVEAL_ANIMATIONS + ");";
            document.head.prepend(script);
        }, JSON.stringify(EVENT_SCROLL_TO_REVEAL_ANIMATIONS));
    }
}