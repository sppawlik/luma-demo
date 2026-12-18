// Copies browser dependencies from node_modules into public/vendor (served statically by Vercel).
import {mkdir, copyFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url))
const out = root + 'public/vendor/'
await mkdir(out, {recursive: true})
const files = {
  'lucide.min.js': 'node_modules/lucide/dist/umd/lucide.min.js',
  'supabase.js': 'node_modules/@supabase/supabase-js/dist/umd/supabase.js',
  'dm-sans.woff2': 'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  'fraunces.woff2': 'node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2'
}
for (const [name, src] of Object.entries(files)) await copyFile(root + src, out + name)
console.log('vendor files copied:', Object.keys(files).join(', '))
