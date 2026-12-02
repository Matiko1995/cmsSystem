# Nuxt Enterprise CMS Product Goal

## Objective

Build a distributable, template-language-driven enterprise CMS with Nuxt.js. The product should cover the practical website-management workflows found in PbootCMS, DedeCMS, and Empire CMS without depending on PHP or a third-party content editor.

## Product Model

- Each enterprise receives an independently deployable CMS instance.
- Nuxt renders the public site and provides the local administration UI and server API.
- SQLite is the local and Node deployment store; Cloudflare D1 is the Workers production store.
- Cloudflare Images or R2 stores media assets.
- Site configuration, templates, categories, content, forms, users, permissions, and audit data live in the database.
- Import/export formats are portability boundaries, not the daily source of truth.

## Template Language

The template system must support reusable layouts, includes, site variables, navigation/category loops, content lists, detail fields, conditions, pagination, forms, and safe extension fields. Templates are data-driven and sandboxed; they must not execute arbitrary server-side JavaScript.

## Distribution Target

The primary production target is Cloudflare Workers + D1 + Images/R2. Local development must remain usable with Node.js and a file-backed SQLite database.

## First Product Milestones

1. Define a safe template language and compile/render contract.
2. Stabilize a storage adapter shared by SQLite and D1.
3. Complete content, category, page, slide, link, form, media, and site configuration workflows.
4. Add installer, local administrator authentication, RBAC, CSRF protection, audit logs, backup, and restore.
5. Package repeatable enterprise deployment and upgrade migrations for Cloudflare.

## Validation

- Template fixtures render deterministically from database records.
- CRUD and migration tests pass on SQLite and D1-compatible SQL.
- A clean enterprise instance can be initialized, configured, backed up, restored, upgraded, and deployed without a Git provider login.
- Public pages and the administration UI pass desktop and mobile browser checks.
