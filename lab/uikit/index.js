// @ts-check
import { instantiate } from './instantiate.js';
import { defaultBrowserSetup } from './platforms/browser.js';


/** @type {import('./index.d').init} */
async function initBrowser(_options) {
    /** @type {import('./index.d').Options} */
    const options = _options || {
    };
    let module = options.module;
    if (!module) {
        module = fetch(new URL("UIKitSettings.wasm.gz", import.meta.url)).then(response => {
            if (!response.ok) throw Error("Module download failed " + response.status);
            const body = response.headers.get("Content-Encoding") === "gzip"
                ? response.body : response.body.pipeThrough(new DecompressionStream("gzip"));
            return new Response(body, { headers: { "Content-Type": "application/wasm" } });
        })
    }
    const instantiateOptions = await defaultBrowserSetup({
        module,
    })
    return await instantiate(instantiateOptions);
}


/** @type {import('./index.d').init} */
export async function init(options) {
        return initBrowser(options);
    }