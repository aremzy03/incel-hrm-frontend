---
version: 1
slug: "app-hrm-dashboard-publications-page-tsx"
primary_target: "app/(hrm)/dashboard/publications/page.tsx"
related_targets:
  - "app/(hrm)/dashboard/publications/[id]/page.tsx"
  - "app/(hrm)/dashboard/publications/new/page.tsx"
  - "app/(hrm)/dashboard/publications/[id]/edit/page.tsx"
---

Mode: Operate.

The library is the dashboard entry for company publications. Staff read what HR has published. HR drafts, publishes, and archives on the same pages. The reader is a reading column inside this shell. Leave policies stay in the leave module.

## Direction contract

THESIS: The library opens on the documents a person can read, newest published first, each row the document itself. It refuses a content system, a metrics band, and a grid of icon cards.

OWN-WORLD: The committed indigo HR portal. PageHeader, one surface-container-lowest panel with outline-variant borders, Plus Jakarta Sans, and the existing status pills for draft, published, and archived.

STORY: Staff scan a title and summary and open the document. HR writes on the same library and publishes when staff should see it. Archive removes it from the staff list without deleting the words.

FIRST VIEWPORT: Title Publications and a one-line subtitle. HR’s New publication sits in the header. Below, one panel of rows: title, summary, then category and date. The whole row is the link, and keyboard focus rings the row. Narrow screens stack title, summary, then meta. The reader is a single column of about 70 characters: title, meta, then the body.

FORM: Locked brief, seed: none (pinned). "Build a publication library, not a content management system. The first version is a list, a reading page, and an HR form with Publish and Archive."

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
