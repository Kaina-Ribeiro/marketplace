/**
 * Inline script for <head>: marks <html data-scrolling> while the page scrolls and for 300 ms after. The
 * `:hover` rules wait for the mark to go away (postcss-still-hover.mjs), so cards that pass under a parked
 * mouse are not drawn again. Without a mouse it never turns on: there is no hover to hold.
 */
export const scrollBootScript = `(function(){var r=document.documentElement,t=0,m=matchMedia("(hover: hover) and (pointer: fine)");addEventListener("scroll",function(){if(!m.matches)return;if(t)clearTimeout(t);else r.setAttribute("data-scrolling","");t=setTimeout(function(){t=0;r.removeAttribute("data-scrolling")},300)},{passive:true,capture:true})})()`
