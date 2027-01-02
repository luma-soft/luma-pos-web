/**
 * React (19.2) keeps a streamed page's loading skeleton up for 300 ms after the
 * first paint even when the content has already arrived (`$RT` in its inline
 * runtime is the time of that paint). Over the store's tunnel the content comes
 * a few milliseconds behind the skeleton, so that wait was half of every page
 * open. A `$RT` that always lies 300 ms back reveals content on arrival.
 * If React stops using `$RT`, this does nothing.
 *
 * Must be a plain inline script: next/script's beforeInteractive runs only once
 * the JS bundles are in, after the wait has been scheduled.
 */
export const REVEAL_STREAMED_CONTENT_INIT =
  `try{Object.defineProperty(window,"$RT",{configurable:true,get:function(){return -300},set:function(){}})}catch(e){}`;
