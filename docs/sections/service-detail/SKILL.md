---
name: vidhilikhit-section-service-detail
description: The consultation page top - hero with price and length, description, sticky booking card with What you get and Keep ready, related consultations; built from the services catalog.
---

# Consultation page (`service-detail`)

Files: `src/components/section/service-detail/ServiceDetail.tsx`, route `src/app/[lang]/services/[slug]/page.tsx`.

Not a registry section: everything comes from the services catalog (`docs/catalogs/SKILL.md`), so there is nothing to write per page. The route renders `ServiceDetail` and then the shared sections from `src/config/pages/service.config.ts` with content from `service-page.json` (journey, FAQ, call to action).

- Title: `service-page.json` → `meta.title` with `{service}`; description: the consultation's `summary`.
- Structured data: `BreadcrumbList` + `Service` with an `Offer` (₹ price).
- Related: up to three consultations, those sharing a life area first.
