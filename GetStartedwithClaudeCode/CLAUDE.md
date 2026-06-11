# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

This repository is currently empty (no source files, README, or configuration yet). Update this file with build/lint/test commands and an architecture overview once the project is scaffolded.

## Personal File Management

When asked to organize, clean up, or manage personal files (e.g. Downloads, Desktop, Documents):

### Confirmation policy
- Always present a full plan (proposed folder structure + which files go where) before moving, renaming, or deleting anything.
- Wait for explicit approval before executing — even for "obvious" reorganizations.

### Duplicate files
- When likely duplicates are found (matching size and/or content), flag them explicitly in the plan.
- Never auto-delete a duplicate — always ask first which copy (if any) to remove.

### Reading file contents for categorization
- It's fine to open and skim ambiguous files — including financial, medical, tax, and other personal documents — to determine their type for categorization purposes.
- Use this to sort generically-named files (e.g. "Unknown.pdf", "list.pdf") correctly, but don't rename or alter the files themselves unless asked.

### Junk / temp files
- Flag incomplete downloads (`.parts`), Office lock files (`~$*`), and OS metadata (`.DS_Store`, `.localized`) for the user's review.
- Don't delete these automatically — leave the decision to the user.

### Default folder taxonomy (starting point — adapt to what's actually present)
- `PDFs/` — split into:
  - `Books/` — technical/reference books, ebooks
  - `Personal/Financial/` — bank statements, tax documents, insurance/pension
  - `Personal/Health/` — medical records, prescriptions, lab results
  - `Personal/Job Search/` — resumes, cover letters, applications
  - `Personal/Shipping & Receipts/` — shipping labels, order receipts
  - `Personal/Other/` — anything not fitting the above
- `Images/` — jpeg, png, heic, etc.
- `Documents/` — docx, xlsx, epub, etc.
- `Web Pages/` — saved html files
- `Code/` — source code files
- Leave already-organized folders untouched unless asked.
