-- The render's reader: pandoc's `markdown`, with `// tw-line:<first>-<last>` before each top-level
-- block so a typst error can be traced to its markdown lines (docs/rendering.md, "Render service").

-- Commonmark's own block for one wrapped in a sourcepos Div, and its lines.
local function positioned(block)
  local pos = block.attributes and block.attributes['data-pos']
  if block.tag == 'Div' and block.attributes.wrapper == '1' and #block.content == 1 then
    block = block.content[1]
  end
  if not pos then return block, nil end
  local first, last, column = pos:match('(%d+):%d+%-(%d+):(%d+)$')
  if not first then return block, nil end
  first, last = tonumber(first), tonumber(last)
  -- The end is exclusive: column 1 means the block ended on the line before.
  if tonumber(column) == 1 and last > first then last = last - 1 end
  return block, first, last
end

-- Its first 40 characters: enough to tell blocks apart, short of the escapes the dialects read differently later on.
local function text_of(block)
  local text = block.tag == 'RawBlock' and block.text or pandoc.utils.stringify(block)
  return (text:gsub('%s+', ' '):match('^%s*(.-)%s*$'):sub(1, 40))
end

-- Same type and start, since the dialects can split the same lines into blocks of the same types
-- differently; commonmark has no raw_tex, so a `\newpage` line is a paragraph there.
local function same(markdown, commonmark)
  local tags = markdown.tag == commonmark.tag
    or (markdown.tag == 'RawBlock' and commonmark.tag == 'Para')
  return tags and text_of(markdown) == text_of(commonmark)
end

local function marker(text)
  return pandoc.RawBlock('typst', '// ' .. text)
end

function Reader(input, opts)
  local text = tostring(input)
  local doc = pandoc.read(text, 'markdown', opts)
  local ok, cm = pcall(pandoc.read, text, 'commonmark_x+sourcepos')
  if not ok then return doc end
  local blocks = pandoc.Blocks({})
  -- The next commonmark block not yet paired; one the dialects split differently is skipped over.
  local next_cm = 1
  for _, block in ipairs(doc.blocks) do
    local found = nil
    for j = next_cm, #cm.blocks do
      local other, first, last = positioned(cm.blocks[j])
      if first and same(block, other) then
        found = 'tw-line:' .. first .. '-' .. last
        next_cm = j + 1
        break
      end
    end
    -- No line is better than a wrong one.
    blocks:insert(marker(found or 'tw-end'))
    blocks:insert(block)
  end
  blocks:insert(marker('tw-end'))
  doc.blocks = blocks
  return doc
end
