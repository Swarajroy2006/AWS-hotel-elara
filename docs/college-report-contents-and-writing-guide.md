# College Report — Index and Formatting Guide

This file is a companion guide for preparing the final printed report from [college-project-report.md](./college-project-report.md).

## Suggested page order

1. Cover / title page
2. Certificate
3. Declaration
4. Acknowledgement
5. Abstract
6. Preface
7. Table of Contents (generate automatically after final formatting)
8. List of Figures
9. List of Tables
10. Abbreviations / Glossary
11. Chapter 1 — Introduction
12. Chapter 2 — Concept and Problem Analysis
13. Chapter 3 — Theoretical Background
14. Chapter 4 — Software Requirements Specification
15. Chapter 5 — Design Solution and Methodology
16. Chapter 6 — Source Code and AWS Connections
17. Chapter 7 — Data Design
18. Chapter 8 — Coding Standards and Assumptions
19. Chapter 9 — Testing and Result Analysis
20. Chapter 10 — Future Scope
21. Chapter 11 — Conclusion
22. References
23. Appendices

## Formatting defaults (confirm college template first)

- Paper: A4.
- Body text: Times New Roman 12 pt or the exact institutional standard.
- Chapter heading: 16 pt bold.
- Section heading: 14 pt bold.
- Line spacing: 1.5.
- Paragraph alignment: justified, where required by the college.
- Margins: use institutional instructions; a common academic binding layout is wider on the left than the right.
- Page numbering: front matter can use Roman numerals; main chapters use Arabic numerals, subject to the college's rule.
- Caption all figures and tables and refer to them in the text.
- Generate the Table of Contents, List of Figures and List of Tables in the word processor after final pagination.

## Suggested figures to create / insert

| Figure | Title |
|---|---|
| Fig. 1.1 | Hotel Elara home page |
| Fig. 2.1 | Existing and proposed process comparison |
| Fig. 3.1 | MVC / layered architecture |
| Fig. 3.2 | Lex bot intent and slot concept |
| Fig. 5.1 | Overall Hotel Elara system architecture |
| Fig. 5.2 | Lex–Lambda integration architecture |
| Fig. 5.3 | Project file structure |
| Fig. 5.4 | Project Gantt chart / 15-week schedule |
| Fig. 7.1 | Logical entity relationship diagram |
| Fig. 7.2 | DynamoDB single-table key design |
| Fig. 7.3 | Level 0 data-flow diagram |
| Fig. 7.4 | Level 1 chatbot data-flow diagram |
| Fig. 7.5 | Booking transaction lifecycle |
| Fig. 9.1 onward | Actual manual test screenshots |

## Factual checks before submission

- Do not describe DynamoDB as a relational SQL database. The report uses logical entities and an ER-style diagram to explain relationships, but persistence is a DynamoDB single-table design.
- Do not claim an SNS integration unless an SNS topic, subscription and publish workflow have been implemented and tested.
- Do not claim the contact form sends email; the repository README currently states that it validates but does not deliver messages.
- Do not claim live Razorpay payments; current code is Test Mode only.
- Do not claim chatbot booking creation/cancellation; Lambda is designed for read-only room/facility fulfillment and directs account actions to the website.
- Do not report chatbot as part of main branch until the feature branch is merged.
- Do not report the deployed website chatbot as verified unless the deployed Express AWS identity, Lex call and UI end-to-end test have all passed.
- Do not invent test results, LOC/KLOC, screenshots, staff names or college signatures.

## Recommended final review

Before printing, have one developer compare the report against the latest main code, one AWS integrator verify the Lex/Lambda and IAM statements against the current deployed account, and one tester reconcile the test tables against recorded evidence.
