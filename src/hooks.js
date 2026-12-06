// Late-bound functions that later modules extend. The UI is built in layers: office, hybrid and
// performance views add to render(), inspect() and friends. ES module bindings can't be
// reassigned from outside, so each layer calls extend() during setup, in load order.
//
//   export const render = extensible(baseRender);
//   render.extend(prev => { prev(); refreshOffice(); });   // runs base, then the extension
//
// Callers always reach the outermost layer; an extension decides whether and when to call prev.
export function extensible(base) {
  let impl = base;
  const call = (...args) => impl(...args);
  call.extend = wrapper => {
    const prev = impl;
    impl = (...args) => wrapper(prev, ...args);
  };
  return call;
}
