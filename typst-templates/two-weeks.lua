-- Turns the markdown conventions in docs/rendering.md ("Resume markdown") into what
-- the templates expect. Front matter settings are checked here and reach the
-- templates as raw typst, so the templates never see user text in code position.

-- Generated so the form and this filter can't check the built-in settings differently (sc-532).
-- BEGIN generated from STYLE_SETTINGS by `npm run style-rules`
local RULES = {
  { key = 'paper', type = 'choice', must = 'letter or a4', options = { 'letter', 'a4' }, default = 'letter' },
  { key = 'margin', type = 'length', must = 'a length up to 2in, like 0.75in, 2cm or 15mm', default = { resume = '0.6in', ['cover-letter'] = '1in' }, units = { ['in'] = 2, cm = 5, mm = 50, pt = 144 }, min = 0 },
  { key = 'font', type = 'font', must = 'a font family name, like Libertinus Serif' },
  { key = 'font-size', type = 'length', must = 'from 7 to 16pt, like 11pt', default = { resume = '10.5pt', ['cover-letter'] = '11pt' }, units = { pt = 16 }, min = 7, bareUnit = 'pt' },
  { key = 'line-spacing', type = 'choice', must = 'tight, normal, or relaxed', options = { 'tight', 'normal', 'relaxed' } },
  { key = 'accent', type = 'color', must = 'a hex color like #1f4e79', default = '#1f4e79' },
  { key = 'heading-case', type = 'choice', must = 'upper or as-written', options = { 'upper', 'as-written' } },
  { key = 'heading-rule', type = 'boolean', must = 'true or false', options = { 'true', 'false' } },
  { key = 'name-align', type = 'choice', must = 'center or left', options = { 'center', 'left' } },
  { key = 'contact-separator', type = 'choice', must = '|, ·, or •', options = { '|', '·', '•' } },
}
-- END generated

-- Choice values typst spells differently: its paper names, and alignments rather than strings.
local AS_TYPST = {
  paper = { letter = '"us-letter"', a4 = '"a4"' },
  ['name-align'] = { center = 'center', left = 'left' },
}

local stringify = pandoc.utils.stringify

-- The render service shows the message and points at the key's front matter line.
local function fail(key, message)
  error('two-weeks[' .. key .. ']: ' .. key .. ' ' .. message, 0)
end

local function raw(text)
  return pandoc.MetaInlines({ pandoc.RawInline('typst', text) })
end

local function typst_string(text)
  return '"' .. text:gsub('\\', '\\\\'):gsub('"', '\\"'):gsub('\r?\n', ' ') .. '"'
end

-- Not `%s`, which on Windows also matches byte A0 and so cuts the end off "à".
local function trim_text(text)
  return text:match('^[ \t\r\n]*(.-)[ \t\r\n]*$')
end

local function setting(meta, key)
  local value = meta[key]
  if value == nil then return nil end
  local text = trim_text(stringify(value))
  if text == '' then return nil end
  return text
end

-- An http(s) url as is, a bare site ("www.jane.dev/cv", "github.com/jane") with
-- https:// added so the PDF link opens it, else nil.
local function as_url(text)
  if text:match('^https?://%S+$') then return text end
  if text:find('[%s@]') then return nil end
  local host = text:match('^([^/?#]+)')
  if host and host:match('^[%w%-]+%.[%w%.%-]*%a$') then return 'https://' .. text end
  return nil
end

-- "https://www.github.com/jane/" reads as "github.com/jane".
local function url_label(url)
  return url:gsub('^https?://', ''):gsub('^www%.', ''):gsub('/$', '')
end

local function inlines(value)
  if pandoc.utils.type(value) == 'Inlines' then return value end
  if pandoc.utils.type(value) == 'Blocks' then return pandoc.utils.blocks_to_inlines(value) end
  return pandoc.Inlines({ pandoc.Str(stringify(value)) })
end

-- A `[label](jane.dev)` target with no scheme would be a broken relative link in the PDF.
local function fix_targets(content)
  return content:walk({
    Link = function(link)
      if not link.target:match('^%a[%w+.-]*:') then link.target = as_url(link.target) or link.target end
      return link
    end,
  })
end

-- A url, a `text:`/`url:` pair, or markdown like "[label](url)".
local function link_item(value)
  if pandoc.utils.type(value) == 'table' then
    local given = value.url and stringify(value.url) or ''
    local url = as_url(given)
    if not url then
      fail('links', 'entry needs a url like https://jane.dev, not "' .. given .. '"')
    end
    local text = value.text and stringify(value.text) or ''
    return pandoc.Inlines({ pandoc.Link(text ~= '' and text or url_label(url), url) })
  end
  local url = as_url(stringify(value))
  if url then return pandoc.Inlines({ pandoc.Link(url_label(url), url) }) end
  return fix_targets(inlines(value))
end

local function list(value)
  if value == nil then return {} end
  if pandoc.utils.type(value) == 'List' then return value end
  return { value }
end

-- name/email/phone/location/links → one `contact` list the template joins.
local function contact(meta)
  local items = {}
  local email = setting(meta, 'email')
  if email then
    table.insert(items, pandoc.MetaInlines({ pandoc.Link(email, 'mailto:' .. email) }))
  end
  for _, key in ipairs({ 'phone', 'location' }) do
    if setting(meta, key) then table.insert(items, pandoc.MetaInlines(inlines(meta[key]))) end
  end
  for _, item in ipairs(list(meta.links)) do
    local pair = pandoc.utils.type(item) == 'table'
    if pair or stringify(item) ~= '' then
      table.insert(items, pandoc.MetaInlines(link_item(item)))
    end
  end
  return items
end

-- Per type, so a new built-in setting of a known type needs no Lua.
local CHECKS = {}

function CHECKS.choice(rule, value)
  for _, option in ipairs(rule.options) do
    -- Lowering first can mangle UTF-8 under a Latin-1 locale (Windows).
    if value == option or value:lower() == option then
      local spelled = AS_TYPST[rule.key]
      if not spelled then return typst_string(option) end
      -- A new option in STYLE_SETTINGS needs its spelling here; the parity test shows a gap.
      return spelled[option] or error('two-weeks.lua has no typst for ' .. rule.key .. ' ' .. option, 0)
    end
  end
end

function CHECKS.boolean(rule, value)
  for _, option in ipairs(rule.options) do
    if value == option then return option end
  end
end

-- A number with a unit from `units`; a bare one takes `bareUnit`.
function CHECKS.length(rule, value)
  local number, unit = value:match('^(%d*%.?%d+)%s*(%a*)$')
  if unit == '' then unit = rule.bareUnit or '' end
  local n, max = tonumber(number), rule.units[unit]
  if n and max and n <= max and n >= (rule.min or 0) then return number .. unit end
end

function CHECKS.color(_, value)
  if value:match('^#%x%x%x%x%x%x$') then return 'rgb("' .. value .. '")' end
end

function CHECKS.font(_, value)
  local length = utf8.len(value)
  if length and length <= 100 and not value:find('%c') then return typst_string(value) end
end

-- Full templates read each setting as a variable, as before the rules were generated.
local function variable(key)
  return 'tw' .. (key:gsub('^%l', string.upper):gsub('%-(%l)', string.upper))
end

-- The checked value as raw typst; nil when unset with no default, so the style's own applies.
local function checked(meta, rule, kind)
  local given = meta[rule.key]
  local value = type(given) == 'boolean' and tostring(given) or setting(meta, rule.key)
  if not value then
    value = type(rule.default) == 'table' and rule.default[kind] or rule.default
    if not value then return nil end
  end
  local typst = CHECKS[rule.type](rule, value)
  if not typst then fail(rule.key, 'must be ' .. rule.must .. ', not "' .. value .. '"') end
  return typst
end

function Meta(meta)
  local kind = stringify(meta.kind or '') == 'cover-letter' and 'cover-letter' or 'resume'
  local args = {}
  for _, rule in ipairs(RULES) do
    local value = checked(meta, rule, kind)
    if value then
      meta[variable(rule.key)] = raw(value)
      table.insert(args, rule.key .. ': ' .. value .. ',')
    end
  end
  -- The glue template passes these to style.typ's resume() or cover-letter().
  meta.twStyleArgs = raw(table.concat(args, ' '))
  -- A bare empty table would reach the template as `true`.
  meta.twContact = pandoc.MetaList(contact(meta))
  local name = setting(meta, 'name')
  if name then meta.twNameText = raw(typst_string(name)) end
  local address = list(meta.address)
  if #address > 0 then meta.address = address end
  return meta
end

local function to_typst(content)
  local text = pandoc.write(pandoc.Pandoc({ pandoc.Plain(content) }), 'typst', { wrap_text = 'none' })
  return '[' .. text:gsub('[ \t\r\n]+$', '') .. ']'
end

local function trim(parts)
  while #parts > 0 and parts[1].t == 'Space' do parts:remove(1) end
  while #parts > 0 and parts[#parts].t == 'Space' do parts:remove(#parts) end
  return parts
end

-- Splits on `|`, inside a word too ("Engineer|Acme"). Empty parts are dropped;
-- the second result says the last part was empty, which an entry reads as no right side.
local function split_on_pipes(content)
  local parts = { pandoc.Inlines({}) }
  for _, el in ipairs(content) do
    if el.t == 'Str' and el.text:find('|', 1, true) then
      local pieces = {}
      for piece in (el.text .. '|'):gmatch('([^|]*)|') do table.insert(pieces, piece) end
      for i, piece in ipairs(pieces) do
        if i > 1 then table.insert(parts, pandoc.Inlines({})) end
        if piece ~= '' then parts[#parts]:insert(pandoc.Str(piece)) end
      end
    else
      parts[#parts]:insert(el)
    end
  end
  local kept = {}
  for _, part in ipairs(parts) do
    trim(part)
    if #part > 0 then table.insert(kept, part) end
  end
  return kept, #parts > 1 and #parts[#parts] == 0
end

-- `### Title | Company | Location | Dates`: the first part bold, the last right-aligned.
-- A trailing `|` (`### Title | Company |`) keeps every part on the left.
function Header(el)
  if el.level ~= 3 then return nil end
  local parts, no_right = split_on_pipes(el.content)
  if #parts == 0 or (#parts < 2 and not no_right) then return nil end
  local last = no_right and #parts or #parts - 1
  local details = {}
  for i = 2, last do table.insert(details, to_typst(parts[i])) end
  local args = {
    to_typst(parts[1]),
    '(' .. table.concat(details, ', ') .. (#details == 1 and ',' or '') .. ')',
    no_right and '[]' or to_typst(parts[#parts]),
  }
  return pandoc.RawBlock('typst', '#entry(' .. table.concat(args, ', ') .. ')')
end

-- `\newpage` or `\pagebreak` on its own line.
function RawBlock(el)
  if el.format == 'tex' or el.format == 'latex' then
    if el.text:match('^%s*\\newpage%s*$') or el.text:match('^%s*\\pagebreak%s*$') then
      return pandoc.RawBlock('typst', '#pagebreak()')
    end
  end
  return nil
end

-- By `signature-size`: an image's height, and the font size that looks about as tall.
local SIGNATURE_SIZES = {
  small = { image = '0.4in', font = '24pt' },
  medium = { image = '0.6in', font = '32pt' },
  large = { image = '0.85in', font = '44pt' },
}

-- The letter's signature as a typst block, or nil without one. An image wins over a font.
local function signature(meta)
  local font, image = setting(meta, 'signature-font'), setting(meta, 'signature-image')
  if not font and not image then return nil end
  -- The look had a setting by one of these names first, so they mean what it says.
  if meta['tw-own-signature'] then return nil end
  local size = setting(meta, 'signature-size') or 'medium'
  local sizes = SIGNATURE_SIZES[size:lower()]
  if not sizes then fail('signature-size', 'must be small, medium, or large, not "' .. size .. '"') end
  local mark
  if image then
    -- What a screen reader says, and what a tool that reads the PDF's text finds.
    local name = setting(meta, 'name')
    local alt = typst_string(name and 'Signature of ' .. name or 'Signature')
    local call = 'image(' .. typst_string(image) .. ', alt: ' .. alt .. ', '
    -- Measured, since a wide picture at full height would run off the page. The comment
    -- tells the render service that an error on this line is about the image.
    mark = '#layout(space => { let mark = ' .. call .. 'height: ' .. sizes.image
      .. '); if measure(mark).width > space.width { ' .. call .. 'width: 100%) } else { mark } }) // tw-signature'
  else
    local family = CHECKS.font(nil, font)
    if not family then fail('signature-font', 'must be a font family name, not "' .. font .. '"') end
    -- Signed as something else ("Joe Hahn" for Joseph), else the name. Nothing to write without either.
    local written = setting(meta, 'signature-text') and 'signature-text' or 'name'
    if not setting(meta, written) then return nil end
    -- By its ink, or a long tail runs into the name below.
    mark = '#text(font: ' .. family .. ', size: ' .. sizes.font
      .. ', top-edge: "bounds", bottom-edge: "bounds")' .. to_typst(inlines(meta[written]))
  end
  -- Sticky, so a page break can't part it from the name below.
  return pandoc.RawBlock('typst', '#block(above: 0.8em, below: 0.8em, sticky: true)[\n' .. mark .. '\n]')
end

-- The inlines before and from the first line of a paragraph that `matches`, or nil.
local function cut_at_line(block, matches)
  if block.t ~= 'Para' and block.t ~= 'Plain' then return nil end
  local content = block.content
  local start, line = 1, pandoc.Inlines({})
  for i = 1, #content + 1 do
    local el = content[i]
    if not el or el.t == 'SoftBreak' or el.t == 'LineBreak' then
      if matches(trim_text(stringify(line))) then
        local before, from = pandoc.Inlines({}), pandoc.Inlines({})
        for j, part in ipairs(content) do
          if j < start - 1 then before:insert(part) elseif j >= start then from:insert(part) end
        end
        return before, from, i - start + 1
      end
      start, line = i + 1, pandoc.Inlines({})
    else
      line:insert(el)
    end
  end
  return nil
end

-- `\signature` on its own line, which pandoc reads as text since it isn't a TeX command it knows.
local function is_signature_line(line)
  return line == '\\signature'
end

-- Not string.lower, which leaves "É" as it is.
local function name_matcher(meta)
  local lower = pandoc.text.lower
  local names = {}
  -- The letter may end in the name it is signed with rather than the one at its top.
  for _, key in ipairs({ 'name', 'signature-text' }) do
    local name = setting(meta, key)
    if name then names[lower(name)] = true end
  end
  return function(line) return names[lower(line)] == true end
end

-- Signs a cover letter at its `\signature` line, else above the last line that is just the
-- sender's name, else at the end. Done here rather than in style.typ, since each letter has
-- its own copy of that and ones already written would never get it (sc-792). Returns the
-- blocks, where the signature is among them, if anywhere, and whether it only went at the end.
local function sign(doc)
  local mark = signature(doc.meta)
  local blocks, placed = pandoc.Blocks({}), nil
  for _, block in ipairs(doc.blocks) do
    local before, after, length = cut_at_line(block, is_signature_line)
    while before do
      for _ = 1, math.min(length, #after) do after:remove(1) end
      if mark and not placed then
        if #before > 0 then blocks:insert(pandoc.Para(before)) end
        blocks:insert(mark)
        placed = #blocks
      elseif #before > 0 then
        -- Only the line goes; the ones around it stay one paragraph.
        if #after > 0 then before:insert(block.content[#before + 1]) end
        before:extend(after)
        after = before
      end
      block = #after > 0 and pandoc.Para(after) or nil
      if not block then break end
      before, after, length = cut_at_line(block, is_signature_line)
    end
    if block then blocks:insert(block) end
  end
  if placed or not mark then return blocks, placed end
  local is_name = name_matcher(doc.meta)
  for i = #blocks, 1, -1 do
    local before, from = cut_at_line(blocks[i], is_name)
    if before then
      blocks[i] = pandoc.Para(from)
      blocks:insert(i, mark)
      -- "Sincerely," and the name on two lines of one paragraph: it goes between them.
      if #before == 0 then return blocks, i end
      blocks:insert(i, pandoc.Para(before))
      return blocks, i + 1
    end
  end
  blocks:insert(mark)
  return blocks, #blocks, true
end

local CLOSING_ALIGN = { ['bottom-left'] = 'left', ['bottom-right'] = 'right' }

-- How many blocks may follow the signature or name for it to still end the letter.
local MAX_AFTER_NAME = 4

-- The reader's `// tw-line:` markers, which aren't part of the letter.
local function is_marker(block)
  return block.t == 'RawBlock' and block.text:match('^// tw%-') ~= nil
end

-- "Sincerely," or "Mit freundlichen Grüßen": a short line that doesn't end a sentence.
local function is_sign_off(line)
  local length = utf8.len(line)
  return length ~= nil and length > 0 and length <= 60 and not line:match('[%.!%?:;]$')
end

-- Cuts block `i` before inline `at`, and returns where the second half is.
local function cut_block(blocks, i, at)
  if at <= 1 then return i end
  local head, tail = pandoc.Inlines({}), pandoc.Inlines({})
  for j, el in ipairs(blocks[i].content) do
    if j < at - 1 then head:insert(el) elseif j >= at then tail:insert(el) end
  end
  blocks[i] = pandoc.Para(tail)
  blocks:insert(i, pandoc.Para(head))
  return i + 1
end

-- Where the last line of the first `last` inlines of a block starts, when it is a sign-off.
local function sign_off_at(block, last)
  if block.t ~= 'Para' and block.t ~= 'Plain' then return nil end
  local function is_break(j)
    local t = block.content[j].t
    return t == 'SoftBreak' or t == 'LineBreak'
  end
  while last > 0 and is_break(last) do last = last - 1 end
  local start = 1
  for j = 1, last do
    if is_break(j) then start = j + 1 end
  end
  local line = pandoc.Inlines({})
  for j = start, last do line:insert(block.content[j]) end
  return is_sign_off(trim_text(stringify(line))) and start or nil
end

-- The block before `i` that is part of the letter.
local function previous(blocks, i)
  repeat i = i - 1 until i < 1 or not is_marker(blocks[i])
  return i >= 1 and i or nil
end

-- The one or two short lines the blocks before `limit` end in, like "Sincerely," and a name
-- that isn't `name`, in one paragraph or two. Nil when the letter ends in anything else.
local function last_lines(blocks, limit)
  local at_block, at, lines = nil, nil, 0
  local i = previous(blocks, limit)
  local last = i and blocks[i].content and #blocks[i].content
  while last and lines < 2 do
    local from = sign_off_at(blocks[i], last)
    if not from then break end
    at_block, at, lines = i, from, lines + 1
    if from > 1 then
      last = from - 2
    else
      i = previous(blocks, i)
      last = i and blocks[i].content and #blocks[i].content
    end
  end
  if not at then return nil end
  -- Cutting a paragraph takes a "Sincerely," to go by, or the end of a wrapped sentence would move.
  if at > 1 then
    local line = pandoc.Inlines({})
    for j = at, #blocks[at_block].content do
      local el = blocks[at_block].content[j]
      if el.t == 'SoftBreak' or el.t == 'LineBreak' then break end
      line:insert(el)
    end
    if lines < 2 or not stringify(line):match(',%s*$') then return nil end
  end
  return cut_block(blocks, at_block, at)
end

-- Where the closer starts: the sign-off over the signature or name. Without either, the short
-- lines the letter ends in. Nil when there is no telling. `ended` says the signature is only
-- last for want of a better place, so the sign-off and name are over it.
local function closer_start(blocks, signed, ended, meta)
  if ended then return last_lines(blocks, signed) or signed end
  local anchor, before = signed, 0
  if not anchor then
    local is_name = name_matcher(meta)
    for i = #blocks, 1, -1 do
      local head = cut_at_line(blocks[i], is_name)
      if head then
        anchor, before = i, #head
        break
      end
    end
  end
  if not anchor then return last_lines(blocks, #blocks + 1) end
  local above = before == 0 and previous(blocks, anchor) or nil
  local at
  if before > 0 then
    -- "Sincerely," and the name on two lines of one paragraph
    at = sign_off_at(blocks[anchor], before)
  elseif above then
    at = blocks[above].content and sign_off_at(blocks[above], #blocks[above].content)
  end
  local after = 0
  for i = anchor + 1, #blocks do
    if not is_marker(blocks[i]) then after = after + 1 end
  end
  if after > MAX_AFTER_NAME then
    -- A name at the top of the letter, not the one it ends in
    if not signed and not at then return last_lines(blocks, #blocks + 1) end
    return nil
  end
  if before > 0 then return cut_block(blocks, anchor, at or before + 2) end
  return at and cut_block(blocks, above, at) or anchor
end

-- Moves the closer to the foot of the page for `closing-position`. In the body, as with the
-- signature, so that every style gets it.
local function place_closer(blocks, signed, ended, meta)
  local position = setting(meta, 'closing-position')
  if not position or meta['tw-own-closing'] then return blocks end
  position = position:lower()
  if position == 'below-text' then return blocks end
  local align = CLOSING_ALIGN[position]
  if not align then
    fail('closing-position', 'must be below-text, bottom-left, or bottom-right, not "' .. position .. '"')
  end
  local start = closer_start(blocks, signed, ended, meta)
  -- A name typed at the top of a short letter would take the whole letter along.
  if not start or not previous(blocks, start) then return blocks end
  for i = start, #blocks do
    -- Typst refuses one inside a block.
    if blocks[i].t == 'RawBlock' and blocks[i].text:find('pagebreak', 1, true) then return blocks end
  end
  blocks:insert(start, pandoc.RawBlock('typst',
    '#v(1fr)\n#block(width: 100%, breakable: false)[\n#set align(' .. align .. ')'))
  blocks:insert(pandoc.RawBlock('typst', ']'))
  return blocks
end

function Pandoc(doc)
  if stringify(doc.meta.kind or '') ~= 'cover-letter' then return nil end
  local blocks, signed, ended = sign(doc)
  doc.blocks = place_closer(blocks, signed, ended, doc.meta)
  return doc
end
