// The app's pandoc template for a cover letter whose look is a style.typ (sc-317).
// Built-in settings arrive checked from two-weeks.lua; the contract is in docs/rendering.md, "Resume markdown".
#import "/style.typ": cover-letter, entry

#set document($if(twNameText)$title: $twNameText$ + " cover letter", author: $twNameText$$endif$)
$if(smart)$
$else$
#set smartquote(enabled: false)
$endif$
$for(header-includes)$
$header-includes$
$endfor$

// Settings the style declares (sc-320) arrive as JSON data, never as typst source.
#let tw-declared = json(bytes(sys.inputs.at("tw-settings", default: "{}"))).pairs().map(((key, value)) => (key, if type(value) != dictionary { value } else if "color" in value { rgb(value.color) } else { value.length * 1pt })).to-dict()

#show: cover-letter.with(
  ..tw-declared,
  $twStyleArgs$
  name: $if(name)$[$name$]$else$none$endif$,
  contact: ($for(twContact)$[$twContact$], $endfor$),
  date: $if(date)$[$date$]$else$datetime.today().display("[month repr:long] [day padding:none], [year]")$endif$,
  recipient: $if(recipient)$[$recipient$]$else$none$endif$,
  recipient-title: $if(recipient-title)$[$recipient-title$]$else$none$endif$,
  company: $if(company)$[$company$]$else$none$endif$,
  address: ($for(address)$[$address$], $endfor$),
)

$body$
