const jquery = "jquery(?:-\\d+\\.\\d+\\.\\d+)?(?:\\.slim)?(?:\\.min)?.js";
const jqueryMigrate = "jquery-migrate(?:-\\d+\\.\\d+\\.\\d+)?(?:\\.min)?.js";
const GDPRExclusions = [
    ["//ap\\.legalblink\\.it/api/scripts/lb_cs\\.js"], // legalblink

    // https://marketpress.de/shop/plugins/cookie-cracker/
    // ["cookie-cracker/assets/cc-cookies\\.js", "cookie-cracker/assets/cc-ihavecookies\\.js"],
    ["cc-ihavecookies", "cc-cookie"], // matching by script id

    // https://wordpress.org/support/topic/newest-version-3-2-3-causes-a-fatal-error/#post-16861528
    // is_plugin_active('complianz-gdpr-premium/complianz-gpdr-premium.php') || is_plugin_active('complianz-gdpr/complianz-gpdr.php')) {
    // ["/cookiebanner/js/complianz(?:\\.min)?\\.js", "\bcomplianz\b", "\bcmplzBlockedContent\b"],
    ["cmplz-cookiebanner"], // matching by script id

    // is_plugin_active('cookie-notice/cookie-notice.php')) {
    ["/cookie-notice/js/front(?:\\.min)?\\.js", "var cnArgs"],

    // is_plugin_active('gdpr-cookie-compliance/moove-gdpr.php')) {
    ["/gdpr-cookie-compliance/dist/scripts/main(?:\\.min)?\\.js", jquery, jqueryMigrate, "var moove_frontend_gdpr_scripts", "var gdpr_consent__strict"],

    // is_plugin_active('cookie-law-info/cookie-law-info.php')) {
    ["/cookie-law-info/lite/frontend/js/script(?:\\.min)?\\.js", "var _ckyConfig"],

    // is_plugin_active('eu-cookie-law-compliance/tplis-cookies.php')) {
    ["window\\.hasPolisClConsent", jquery, jqueryMigrate],

    // is_plugin_active('iubenda-cookie-law-solution/iubenda_cookie_solution.php')) {
    ["//cdn\\.iubenda\\.com/", "var _iub"],

    // is_plugin_active('cookiebot/cookiebot.php')) {
    ["consent\\.cookiebot\\.com", "consentcdn\\.cookiebot\\.com"],

    // is_plugin_active('cookie-script-com/cookie-script.php')) {
    ["cookie-script.com/s/\\w+\\.js"],

    // cookielaw
    ["cdn\\.cookielaw\\.org/"],

    // must-have-cookie plugin
    ["must-have-cookie/assets", "mhCookie\\s*="],

    // my agile privacy
    ["map_advanced_shield", "my-agile-privacy", "gtag\\(\\s*\"consent\""],
].map(args => args.map(source => new RegExp(source, "i")));

const defaultExclusions = [
    // Astra theme support - excludes both astra-theme-js-js and astra-theme-js-js-extra. The frontend.min.js takes only 6.6kb, so it's not worth it.
    ["astra-theme-js-js"],
    // ["elementor-pro-frontend-js", "elementor-frontend-js", "elementor-pro-webpack-runtime-js", "elementor-webpack-runtime-js", "elementor-frontend-modules-js", jquery, jqueryMigrate, "page-transitions-js"], // elementor-pro + page transitions, eg https://www.therapy-on-line.com/wp-content/plugins/elementor-pro/assets/js/page-transitions.min.js?ver=3.20.2
    ["page-transitions-js"], // elementor-pro page transitions, eg https://www.therapy-on-line.com/wp-content/plugins/elementor-pro/assets/js/page-transitions.min.js?ver=3.20.2
    // ["uncode-", "uncode/library/", "UNCODE\\."], // jquery, jqueryMigrate] // Uncode theme https://alienboo.com/
    // ["ebor-", "smooth-scroll", jquery, jqueryMigrate], // https://leadpress.com/
    ["//cdn\\.tailwindcss\\.com", "tailwind\\.config"], // tailwindcss runtime compiler, should be replaced with pre-proccessing
    ["//web\\.webformscr\\.com/apps/fc3/build/loader\\.js", ] // formstack forms, they rely on the script url to load the form, so create invalid urls
].map(args => args.map(source => new RegExp(source, "i")));

const CDNRewriteExclusions = [
    "//www\\.google\\.com/", // recaptcha and rest
    "//video\\.onnetwork\\.tv/", // https://www.onnetwork.tv/ video ad network
    "//images\\.dmca\\.com/", // https://www.dmca.com/ protection
    "//cdn\\.trustindex\\.io/", // https://www.trustindex.io/ trust badges
    "//\\w+\\.cloudfront\\.net/", // cloudfront
    "//static\\.cloudflareinsights\\.com/", // cloudflare analytics
    "//maps\\.google\\.com/",
    "//moderate\\.cleantalk\\.org/", // https://cleantalk.org/ spam protection
    "//\\w+\\.cookiebot\\.com/",
    "//\\w+\\.publytics\\.net/", // https://publytics.net/ ad network
    "//\\w+\\.iubenda\\.com/", // https://www.iubenda.com/
    "/wp-content/plugins/ameliabooking/",
    // NOTICE double slash in \\w+ and \\. !
].map(re => new RegExp(re, "i"));

const scriptsToRemove = [
    "/litespeed-cache/js/webfontloader(?:\\.min)?\\.js/",
    // "let jqueryParams=\\[\\],jQuery=", // Divi jQuery mock https://github.com/wp-media/wp-rocket/issues/5153
    // "jqueryParams\\.length&&\\$\\.each", // Divi jQuery mock https://github.com/wp-media/wp-rocket/issues/5153
    "document\\.getElementById\\('divi-style-parent-inline-inline-css'\\)",
].map(re => new RegExp(re, "i"));

export default async ({ exclusions, excludeGDPR = false, googleMapsApiKey = null }) => {
    const preconnects = new Set();
    exclusions = exclusions.map(exclusion => {
        if (typeof exclusion === "string") {
            return exclusion;
        } else if (typeof exclusion === "object") {
            if (exclusion.type !== "RegExp") {
                throw new Error("exclude.regexps contains a non-regexp");
            }
            if (!Object.prototype.hasOwnProperty.call(exclusion, "source")) {
                throw new Error("exclude.regexps contains a regexp without a source");
            }
            if (!Object.prototype.hasOwnProperty.call(exclusion, "flags")) {
                throw new Error("exclude.regexps contains a regexp without flags");
            }
            if (!exclusion.flags.includes("i")) {
                // console.warn("RegExp is not case sensitive");
                exclusion.flags += "i";
            }
            if (!exclusion.source) {
                return null;
            }
            return new RegExp(exclusion.source, exclusion.flags);
        } else {
            throw new Error("exclusion is not a string or regexp");
        }
    }).filter(Boolean);

    const hasWPEmbed = document.querySelector("iframe.wp-embedded-content");

    const exclude = (script) => {
        if (script.hasAttribute("data-fpo-required")) {
            return false;
        }
        if (excludeGDPR) {
            for (let GDPRExclusion of GDPRExclusions) {
                if (GDPRExclusion[0].test(script.outerHTML) && !exclusions.includes(GDPRExclusion[0])) {
                    exclusions.push(...GDPRExclusion);
                    // return false;
                }
            }
        }


        for (let defaultExclusion of defaultExclusions) {
            if (defaultExclusion[0].test(script.outerHTML) && !exclusions.includes(defaultExclusion[0])) {
                exclusions.push(...defaultExclusion);
                // return false;
            }
        }

        for (let exclusion of exclusions) {
            if (typeof exclusion === "string") {
                if (script.outerHTML.includes(exclusion)) {
                    return false;
                }
            } else if (exclusion instanceof RegExp) {
                if (exclusion.test(script.outerHTML)) {
                    return false;
                }
            } else {
                console.warn("exclusion is not a string or regexp", exclusion);
                throw new Error("exclusion is not a string or regexp");
            }
        }

        return true;
    };

    const scripts = [...document.querySelectorAll("script")]
        .filter(exclude)
        .filter(exclude); // second pass includes regexps for identified GDPR scripts

    const rewrites = new Map();
    for (let i = 0; i < scripts.length; i++) {
        const script = scripts[i];
        // I've met type="application/javascript" at https://www.cactocereus.co.uk/
        if (script.type && ![
            "text/javascript",
            "application/ecmascript",
            "text/ecmascript",
            "application/javascript",
            "module"].includes(script.type.trim().toLowerCase())) {
            continue;
        }
        if (script.hasAttribute("data-wpmeteor-nooptimize")) {
            continue;
        }
        if (script.src.startsWith("data:text/javascript")) {
            continue;
        }
        if (script.src && script.src.match(/\/wp-embed(?:\.min)?\.js/) && !hasWPEmbed) {
            script.remove();
            continue;
        }
        if (script.outerHTML.indexOf("window._wpemojiSettings") >= 0) {
            script.remove();
            continue;
        }
        let scriptRemoved = false;
        for (let re of scriptsToRemove) {
            if (re.test(script.outerHTML)) {
                script.remove();
                scriptRemoved = true;
                break;
            }
        }
        if (scriptRemoved) {
            continue;
        }
        if (script.src && googleMapsApiKey && script.src.match(/\/\/maps.googleapis.com\/maps\/api\/js/)) {
            try {
                const src = new URL(script.src);
                if (src.searchParams.has("key")) {
                    src.searchParams.set("key", googleMapsApiKey);
                }
                script.src = src.href;
            } catch {
                 
            }
        }
        // script.setAttribute("data-wpmeteor-after", "REORDER");
        if (script.hasAttribute("src")) {

            const origSrc = script.getAttribute("src");
            // a script with src is most likely a broken, or blocked by 3rd party script
            // eg by My Agile Privacy
            // <script type="text/javascript" src="" id="google-tag-manager-js" data-wp-strategy="async" class=" my_agile_privacy_activate autoscan_mode map_src_script_blocked map_blocked_content" unblocked_src="https://www.googletagmanager.com/gtag/js?id=G-PZZCXLP3PQ" data-cookie-api-key="google_analytics" data-friendly_name="Google Analytics"></script>
            // let's leave loading of such scripts to the 3rd party script
            if (!origSrc) {
                continue;
            }

            if (script.src.match(/\/lordicon-interactive-icons\/dist\/element(?:\.min)?\.js/)) {
                script.setAttribute("async", "");
                continue;
            }

            if (script.src.match(/\/jquery(?:\.min)?\.js/) || script.src.match(/\/jquery-migrate(?:\.min)?\.js/)) {
                script.removeAttribute("async");
            }

            try {
                const absolute = new URL(origSrc, document.location.href);
                const response = await fetch(absolute, {
                    method: "GET",
                    headers: {
                        // this is to signal CacheDecorator
                        // actual request.resourceType() is "Script"
                        "x-resource-type": "Script",
                    },
                    // when no-cors is set, no extra headers are sent
                    // mode: "no-cors",
                });
                if (!response.ok && response.status === 404) {
                    const comment = document.createComment(` ${response.status} ${response.statusText} ${script.outerHTML} `);
                    script.replaceWith(comment);
                    continue;
                }
            } catch (error) {
                const comment = document.createComment(` ${error.message} ${script.outerHTML} `);
                script.replaceWith(comment);
                continue;
            }

            const CDNRewriteDenied = CDNRewriteExclusions.some(exclusion => exclusion.test(origSrc));
            if (!CDNRewriteDenied && document.location.protocol.match(/^https?:/)) {
                try {
                    const absolute = new URL(origSrc, document.location.href);
                    const src = await window.generateScriptCDNUrl(absolute, script.hasAttribute("integrity"));
                    script.setAttribute("data-wpmeteor-src", src);
                    rewrites.set(origSrc, src);
                    rewrites.set(absolute, src);
                } catch {
                     
                }
            } else {
                script.setAttribute("data-wpmeteor-src", origSrc);
                try {
                    preconnects.add(new URL(origSrc, document.location.href).origin);
                } catch {
                     
                }
            }

        }

        if (script.getAttribute("type")) {
            script.setAttribute("data-wpmeteor-type", script.getAttribute("type"));
        }
        // if (script.hasAttribute("async")) {
        //     script.setAttribute("data-wpmeteor-async", "");
        // }
        // if (script.hasAttribute("defer")) {
        //     script.setAttribute("data-wpmeteor-defer", "");
        // }
        // if (script.hasAttribute("integrity")) {
        //     script.setAttribute("data-wpmeteor-integrity", script.getAttribute("integrity"));
        // }
        // if (script.hasAttribute("crossorigin")) {
        //     script.setAttribute("data-wpmeteor-crossorigin", script.getAttribute("crossorigin"));
        // }
        script.type = "javascript/blocked";
        script.removeAttribute("src");
        // script.removeAttribute("async");
        // script.removeAttribute("defer");
        // script.removeAttribute("integrity");
        // script.removeAttribute("crossorigin");

        // if (eventHandlersRewrite) {
        //     const onload = script.getAttribute("onload");
        //     if (onload) {
        //         script.setAttribute("data-wpmeteor-onload", onload);
        //         script.setAttribute("onload", `window.dispatchEvent(new CustomEvent('${EVENT_ELEMENT_LOADED}', { detail: { event: event, target: this } }))`);
        //     }

        //     const onerror = script.getAttribute("onerror");
        //     if (onerror) {
        //         script.setAttribute("data-wpmeteor-onerror", onerror);
        //         script.setAttribute("onerror", `window.dispatchEvent(new CustomEvent('${EVENT_ELEMENT_LOADED}', { detail: { event: event, target: this } }))`);
        //     }
        // }
    }
    document.querySelectorAll("script[type='importmap']").forEach(script => {
        try {
            const importmap = JSON.parse(script.textContent);
            for (let [key, value] of Object.entries(importmap.imports)) {
                if (rewrites.has(value)) {
                    importmap.imports[key] = rewrites.get(value);
                }
            }
            script.textContent = JSON.stringify(importmap);
        } catch {
        }
    });
    return [...preconnects].filter(domain => domain !== document.location.origin);
};