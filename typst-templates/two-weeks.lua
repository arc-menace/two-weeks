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

local function setting(meta, key)
  local value = meta[key]
  if value == nil then return nil end
  local text = stringify(value):match('^%s*(.-)%s*$')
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
  return '[' .. text:gsub('%s+$', '') .. ']'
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
