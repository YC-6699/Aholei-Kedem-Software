
/* everything is defined: the program starts */
// the user's data is made one with the engine's copy first (98-user-store.js)
(USTORE ? USTORE.sync() : Promise.resolve()).then(start);
