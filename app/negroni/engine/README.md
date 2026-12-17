`wall.js`, `shaders.js`, `looks.js` and `bar.js` are copied from `~/dev/negroni/js` at commit
363418e. One change, in `wall.js`: `createWall` takes `wet: false` to skip the glaze
simulation, which the site doesn't use. Change the engine there and copy it again (keeping
that option). The piece's lettering (`mural.js`) and story (`story.js`) aren't used here;
`../run-wall.ts` drives the bar the way `story.js` does.

The `.d.ts` files beside them are ours and type only what `../run-wall.ts` uses.
