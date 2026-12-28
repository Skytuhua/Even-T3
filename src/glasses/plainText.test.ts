import { expect, it } from 'vitest'
import { plainText } from './screens'
import { extractSvg } from './svgImage'

it.each([
  // Code keeps every character.
  ['Edit `src/__init__.py` and `__tests__/a.ts`', 'Edit src/__init__.py and __tests__/a.ts'],
  ['glob `**/*.ts` and `**/*.js`', 'glob **/*.ts and **/*.js'],
  ['`arr[i](x)` and ``a `b` c``', 'arr[i](x) and a `b` c'],
  ['```bash\n# install\nnpm i\n```', '# install\nnpm i\n'],
  ['Run:\n```c++\nint a;\n```\nThen __this__', 'Run:\nint a;\nThen this'],
  ['```ts title="a.ts"\nconst x = a[0](1)\n```', 'const x = a[0](1)\n'],
  ['~~~\n**code**\n~~~', '**code**\n'],
  ['- step\n  ```py\n  def __init__(self): ...\n  ```\n- next', '· step\n  def __init__(self): ...\n· next'],
  // Still being written.
  ['Look:\n```py\ndef __init__', 'Look:\ndef __init__\n'],
  ['Look:\n```', 'Look:\n'],
  // Marks outside code.
  ['def __init__(self) in snake_case_name', 'def init(self) in snake_case_name'],
  ['__bold__, **bold**, ***both***, *soft*, _soft_, ~~gone~~', 'bold, bold, both, soft, soft, gone'],
  ['2 * 3 * 4 and a*b*c', '2 * 3 * 4 and a*b*c'],
  ['# Title\n## Next', 'Title\nNext'],
  ['one\n- [ ] todo\n- [x] done\n+ three\n* four', 'one\n□ todo\n√ done\n· three\n· four'],
  ['[docs](https://x.y/z_(q)) and [b](<c d> "e")', 'docs and b'],
  ['an open [ before [a link](https://x.y)', 'an open [ before a link'],
  ['a\n---\nb', 'a\n\nb'],
  ['<details><summary>More</summary>\nhi<br>there</details>', 'More\nhi\nthere'],
  ['&lt;div&gt; R&amp;D', '<div> R&D'],
  ['Array<string> and a < b', 'Array<string> and a < b'],
  ['![Shot](a.png)', '[image: Shot]'],
])('reads %j as plain words', (markdown, plain) => { expect(plainText(markdown)).toBe(plain) })

it('takes no time over odd text, however long', () => {
  const marks = ['[a ', '[a](', '[a](<', '[a](b "', '![a ', '![a](', '**a ', '__a ', '_a ', '*a ', '~~a ', '`', '`a ', '```\n', '~~~\n', '<details ', '<img ', '<img src="', '<svg ', '<svg>', '| a ', '- ', '# ', '\n', ' ', '&amp']
  const slow = marks.filter(mark => {
    const text = mark.repeat(20_000)
    const started = performance.now()
    plainText(text)
    extractSvg(text)
    // The slowest takes 10 ms. One that takes four times as long for twice the text takes a second here.
    return performance.now() - started > 400
  })
  expect(slow).toEqual([])
})
