# two weeks

A local-first desktop app for running a job search: tracking applications, the companies and people behind them, and the career history used to tailor resumes.

## Job search

**User**:
The one person using this install of the app.

**Job Search**:
One stretch of looking for work, from starting to look until accepting a job. Holds the applications made during it.
_Avoid_: Campaign, hunt

**Job Listing**:
A posted job opening, on a job board or a company's site. Exists only as part of the application tracker that owns it.
_Avoid_: Posting, job, opening

**Application Tracker**:
The user's record of pursuing one job listing within a job search: its status history, contacts, documents, and pros and cons.
_Avoid_: Tracker (alone), lead

**Status Option**:
One entry in the user's configurable list of application statuses (e.g. "Applied", "Ghosted").

**Status Event**:
A dated point on an application tracker's timeline, such as an interview or a pay offer. Takes its status from a status option, copied when picked so later edits to the option don't rewrite history.
_Avoid_: Status update

**Ghosted**:
An application tracker that has gone too long without a status event, marked automatically after the user's chosen number of days or manually by the user.

**Application Goal**:
How many applications the user aims to send over a chosen period.

**Pro / Con**:
A weighted reason for or against an application tracker, written by the user on it.

**Pro/Con Rule**:
A user-defined condition that produces a pro or con automatically on every application tracker it matches.
_Avoid_: Auto pro

## Pay

**Compensation Package**:
What a job pays, as a set of pay streams and benefits in one currency. Can describe a listing's stated pay, or an offer or counteroffer on a status event.
_Avoid_: Salary, comp

**Stated Pay**:
The compensation package a job listing advertises.

**Annual Estimate**:
The user's own yearly total for a package, used in place of the calculated one when the stated pay is unknown or hard to represent.
_Avoid_: Override

**Compensation Item**:
One pay stream or benefit within a package, such as base pay, tips, equity or PTO.

## People and companies

**Company**:
An employer the user is tracking or has applied to. Can be linked to many job listings.

**Contact**:
A person the user knows or has dealt with, optionally at a company.

**Application Contact**:
A contact's role on one application, such as recruiter, referrer or interviewer.

**Reference**:
A contact who can vouch for the user's time at a work experience.

## Career journal

**Journal**:
The user's record of their career, used as raw material for tailored resumes and the AI tools.

**Work Experience**:
A past or current job the user held.
_Avoid_: Job, position, role

**Journal Entry**:
One specific thing worth remembering, such as a project, accomplishment or shoutout. Belongs to a work experience, or stands alone (e.g. a side project).

**Education**:
A school, degree or program the user attended, finished or not.

**Certification**:
A certification or license the user holds or has held.

**Award**:
A recognition the user received, optionally from a work experience.

**Skill**:
Something the user can do, with their years of experience in it. Journal items are linked to skills by tag.

**Tag**:
A label on a journal item naming a skill or topic it shows.

## Documents

**Document**:
A resume or cover letter the app manages in the resume folder: its content plus its own look, kept together as one unit.
_Avoid_: File, resume file

**Resume Folder**:
A folder on disk, visible to the user, that holds their documents. There can be several; they never overlap.

**Primary Resume Folder**:
The resume folder the app creates new documents in.

**Look**:
A document's visual design: layout, fonts and styling, carried with the document.
_Avoid_: Theme, style

**Template**:
A document marked as a starting point for new documents.

**Render**:
Turning a document into its PDF.

**Resume Check**:
An automatic test run on each rendered PDF, such as its page count against the user's limit.
_Avoid_: Validation

**Application Document**:
A resume or cover letter linked to an application tracker: either a document or any file on disk.

**Sent**:
The point at which the user marked an application document as submitted, fixing the version that went out.
