/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />
declare const __APP_VERSION__: string;

// hls.js ships no types for its smaller build; the parts we use are the same.
declare module 'hls.js/light' {
  export { default } from 'hls.js';
}
