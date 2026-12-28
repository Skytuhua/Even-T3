/** One page to fill in the Even Hub portal from: every field of store/listing.md with a Copy button, and the images in order. */
const escape = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const plain = text => text.replace(/\*\*|`/g, '')

export function fields(listing) {
  const line = label => listing.match(new RegExp(`^\\*\\*${label}[^\\n]*?:\\*\\* (.+)$|^\\*\\*${label}\\*\\*[^\\n]*?: (.+)$`, 'm'))?.slice(1).find(Boolean)
  const part = title => listing.match(new RegExp(`^## ${title}[^\\n]*\\n([\\s\\S]*?)(?=\\n## |(?![\\s\\S]))`, 'm'))?.[1].trim()
  const permissions = [...(listing.match(/^### Permissions explained\n([\s\S]*?)(?=\n## )/m)?.[1] ?? '').matchAll(/^\| (?!Permission|---)(.+?) \| (.+?) \|$/gm)].map(([, name, why]) => `${name}: ${why}`).join('\n')
  const all = {
    Name: line('Name'), Tagline: line('Tagline'), Category: line('Category'), Tags: line('Tags'), Description: part('About'),
    'Release notes': part('Release notes'), 'Privacy policy': line('Policy'), 'Source code': line('Source code'),
    Permissions: permissions, 'Data collection': line('Data collection'), 'Notes for the reviewer': part('Reviewer notes'),
  }
  for (const [name, value] of Object.entries(all)) if (!value || value.includes('BLANK')) throw new Error(`store/listing.md has no ${name}`)
  return Object.entries(all).map(([name, value]) => ({ name, value: plain(value) }))
}

export function fillIn(listing, shots) {
  const text = fields(listing).map(({ name, value }) => `<section><header><h2>${escape(name)}</h2><small>${[...value].length} characters</small><button>Copy</button></header><pre>${escape(value)}</pre></section>`).join('\n')
  const image = (path, note) => `<figure><img src="${path}" alt=""><figcaption>${escape(path)}${note ? `<br>${escape(note)}` : ''}</figcaption></figure>`
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Even Hub listing</title>
<style>
  body{max-width:880px;margin:32px auto;padding:0 20px;font:16px/1.5 system-ui,sans-serif;color:#1c1c1c;background:#f4f4f4}
  section{background:#fff;border-radius:6px;padding:14px 18px;margin:12px 0}header{display:flex;align-items:baseline;gap:12px}h2{font-size:16px;margin:0}small{color:#767676;flex:1}
  button{font:inherit;padding:4px 16px;border:0;border-radius:6px;background:#232323;color:#fff;cursor:pointer}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0 0}
  .images{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px}figure{margin:0}img{width:100%;display:block;border-radius:6px;background:#16241a}.icon{width:96px;image-rendering:pixelated}figcaption{font-size:13px;color:#555;margin-top:4px}
</style>
<h1>Even Hub listing</h1>
<p>Copy each field into the portal. The images are in this folder: drag them in from there, in this order.</p>
<section><header><h2>Package</h2></header><pre>t3-code-glasses.ehpk</pre></section>
${text}
<h2>Icon and background</h2><div class="images">${image('icon.png', '24 × 24, transparent').replace('<img', '<img class="icon"')}${image('cover.png', '576 × 288, greyscale')}</div>
<h2>Screenshots</h2><p>576 × 288 with a transparent background. The green behind them is only this page's.</p>
<div class="images">${shots.map(name => image('screenshots/' + name)).join('')}</div>
<script>for (const button of document.querySelectorAll('button')) button.onclick = async () => {
  await navigator.clipboard.writeText(button.closest('section').querySelector('pre').textContent)
  button.textContent = 'Copied'; setTimeout(() => { button.textContent = 'Copy' }, 1500)
}</script></html>
`
}
