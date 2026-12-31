const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

// The original scan exceeds GitHub's single-file limit. Join it without
// re-encoding the pages or changing the PDF's bookmarks.
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'assets/translations/quran-roman-urdu.pdf');
const hash = createHash('sha256');
for (const part of [1, 2, 3]) {
  const bytes = fs.readFileSync(path.join(root, 'translations', `quran-roman-urdu.part${part}`));
  hash.update(bytes);
  fs.writeFileSync(output, bytes, { flag: part === 1 ? 'w' : 'a' });
}
if (hash.digest('hex') !== '3d84280ebc1c8cce6fc863e46c2cb7e581fa4e5260bae59696b13057c72fe452') {
  throw new Error('Assembled Roman Urdu PDF does not match the original');
}
