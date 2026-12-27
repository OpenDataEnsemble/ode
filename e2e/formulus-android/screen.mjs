export const app = 'org.opendataensemble.formulus';

export function readScreen(xml) {
  const nodes = [];
  for (const match of xml.matchAll(/<node\s+([^>]+)>/g)) {
    const attributes = Object.fromEntries(
      Array.from(match[1].matchAll(/([\w-]+)="([^"]*)"/g), ([, key, value]) => [key, value]),
    );
    if (attributes.package !== app || attributes.enabled !== 'true') continue;
    const box = attributes.bounds?.match(/^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/);
    if (!box) continue;
    const [left, top, right, bottom] = box.slice(1).map(Number);
    if (left >= right || top >= bottom) continue;
    nodes.push({
      labels: [attributes.text, attributes['content-desc']].filter(Boolean),
      type: attributes.class,
      x: Math.floor((left + right) / 2),
      y: Math.floor((top + bottom) / 2),
    });
  }
  return nodes;
}

export function labelled(nodes, pattern) {
  return nodes.find(node => node.labels.some(value => pattern.test(value)));
}

export function visitField(nodes, expected) {
  if (!nodes.some(node => node.type === 'android.webkit.WebView')) return;
  if (!labelled(nodes, /Visit code/)) return;
  return nodes.find(node => node.type === 'android.widget.EditText' &&
    (expected === undefined || node.labels.includes(expected)));
}
