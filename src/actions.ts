// Event delegation for markup built from HTML strings. Instead of inline onclick code, elements
// carry data-action="name" plus data-* arguments; modules register what each name does, and one
// listener per event type on the document dispatches. Copies of markup (dialogs and desktop side
// panels reuse rendered HTML) keep working because nothing is bound to individual elements.
//
// Handlers receive (dataset, element, event). Custom ARIA buttons (role="button" on SVG groups)
// also respond to Enter and Space, like native buttons.
/**
 * The clicked element's data-* attributes. Markup that names an action carries the arguments its
 * handler reads, so they are typed as present.
 */
export type ActionData = Readonly<Record<string, string>>;
/** An element with data-action: a button, or an SVG group with role="button". */
type ActionElement = (HTMLElement | SVGElement) & { disabled?: boolean };
export type ActionHandler = (data: ActionData, el: ActionElement, event: Event) => void;

const actions: Record<string, ActionHandler> = {};

export function registerActions(map: Record<string, ActionHandler>): void {
  for (const name of Object.keys(map))
    if (name in actions) throw new Error('Duplicate action ' + name);
  Object.assign(actions, map);
}

function dispatch(el: ActionElement, event: Event): void {
  const handler = actions[el.dataset.action!];
  if (!handler) throw new Error('Unknown action ' + el.dataset.action);
  handler(el.dataset as ActionData, el, event);
}

export function installActions(root: Document = document): void {
  root.addEventListener('click', e => {
    const el = (e.target as Element).closest<ActionElement>('[data-action]');
    if (el && !el.disabled) dispatch(el, e);
  });
  root.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const el = (e.target as Element).closest<ActionElement>('[data-action][role="button"]');
    if (!el) return;
    e.preventDefault();
    dispatch(el, e);
  });
}
