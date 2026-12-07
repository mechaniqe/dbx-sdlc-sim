// Late-bound functions that later modules extend. The UI is built in layers: office, hybrid and
// performance views add to render(), inspect() and friends. ES module bindings can't be
// reassigned from outside, so each layer calls extend() during setup, in load order.
//
//   export const render = extensible(baseRender);
//   render.extend(prev => { prev(); refreshOffice(); });   // runs base, then the extension
//
// Callers always reach the outermost layer; an extension decides whether and when to call prev.
type Fn = (...args: never[]) => unknown;
/** F's call signature, without any properties F has. */
type Call<F extends Fn> = (...args: Parameters<F>) => ReturnType<F>;
/** A function plus extend(): each wrapper receives the previous layer and the call's arguments. */
export type Extensible<F extends Fn> = Call<F> & {
  extend(wrapper: (prev: Call<F>, ...args: Parameters<F>) => ReturnType<F>): void;
};
export function extensible<F extends Fn>(base: F): Extensible<F> {
  let impl = base as Call<F>;
  const call = (...args: Parameters<F>) => impl(...args);
  call.extend = (wrapper: (prev: Call<F>, ...args: Parameters<F>) => ReturnType<F>) => {
    const prev = impl;
    impl = (...args) => wrapper(prev, ...args);
  };
  return call;
}
