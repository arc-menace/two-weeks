#set page(paper: "us-letter", margin: (x: 0.8in, y: 0.7in))
#set text(font: "Liberation Sans", size: 10.5pt)
#set par(leading: 0.6em)
#let section(name) = { v(8pt); text(size: 11.5pt, weight: "bold", upper(name)); v(-7pt); line(length: 100%, stroke: 0.5pt); v(-2pt) }
#let job(title, company, date, ..points) = { v(4pt); [*#company* #h(1fr) #date]; linebreak(); title; list(..points) }
#text(size: 22pt, weight: "bold")[Jordan Avery]

jordan.avery\@example.com | (303) 555-0142 | Denver, CO

#section[Experience]
#job[Operations Coordinator][Tidewell Supply Co.][Mar 2022 - Present][Run scheduling for 14 drivers across three warehouses][Cut late deliveries from 9% to 4% by rebuilding the route plan][Train new coordinators on the inventory system]
#job[Office Assistant][Larkspur Dental Group][Jun 2019 - Feb 2022][Booked 60 appointments a day by phone and email][Moved paper patient files into the new records system]

#section[Education]
#v(4pt)
*Front Range Community College* #h(1fr) May 2019 \
Associate of Arts, Business

#section[Skills]
#list[Excel, Google Sheets, Airtable][Route planning, inventory, vendor contracts][Spanish (conversational)]
