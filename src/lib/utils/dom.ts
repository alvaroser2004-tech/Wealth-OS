/**
 * Updates an element's text without replacing React's text node (setting `textContent`
 * would swap the node and leave React updating a detached one).
 */
export function setText(el: HTMLElement, text: string): void {
  const node = el.firstChild;
  if (node && node.nodeType === Node.TEXT_NODE) node.nodeValue = text;
  // Writing to the element is this helper's whole purpose (a DOM side effect, not data mutation).
  // eslint-disable-next-line ts-patterns/no-param-reassign
  else el.textContent = text;
}
