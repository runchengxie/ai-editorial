// The Cheerio 1.x selectors still read isTag from the domutils namespace.
// domutils 4 delegates that predicate to domhandler and no longer re-exports it.
export * from "domutils-core";
export { isTag } from "domhandler";
