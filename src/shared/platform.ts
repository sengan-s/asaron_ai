declare const __ASARON_FIREFOX__: boolean;

// A build-time constant; tests and the ordinary Vite dev server default to Chrome.
export const IS_FIREFOX = typeof __ASARON_FIREFOX__ !== "undefined" && __ASARON_FIREFOX__;
