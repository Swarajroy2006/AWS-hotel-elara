# HOTEL ELARA
## Hotel Management Platform with an AWS Lex and Lambda Conversational Chatbot

**Project tagline:** Stay Beyond Expectations  
**Project category:** Web Application and Cloud-Based Conversational System  
**Project type:** Academic / Software Development Project  
**Proposed duration:** 3 months and 15 days (approximately 15 weeks)  
**Team size:** 6 members  
**Repository:** https://github.com/Swarajroy2006/AWS-hotel-elara

> **Academic submission note:** This document is a report-ready draft based on the repository and the stated college assignment. Replace bracketed fields with college, department, mentor, team-member and submission details. Add your own screenshots, signed pages, actual test evidence and references. Do not present proposed or branch-only features as completed production features.

---

# FRONT MATTER

## Title Page

**HOTEL ELARA — STAY BEYOND EXPECTATIONS**  
**A Hotel Management Web Platform with an Amazon Lex and AWS Lambda Conversational Chatbot**

A project report submitted in partial fulfilment of the requirements for the award of the degree of **Bachelor of Computer Applications (BCA)**.

**Submitted by:**  
[Team Member 1 – Name / Roll Number]  
[Team Member 2 – Name / Roll Number]  
[Team Member 3 – Name / Roll Number]  
[Team Member 4 – Name / Roll Number]  
[Team Member 5 – Name / Roll Number]  
[Team Member 6 – Name / Roll Number]

**Under the guidance of:**  
[Project Guide / Faculty Name]

**Department of Computer Applications**  
[College / Institution Name]  
[University Name]  
**Academic Session:** [2026–2027]  
**Submission Date:** [DD Month YYYY]

## Certificate

This is to certify that the project entitled **“Hotel Elara — A Hotel Management Web Platform with an Amazon Lex and AWS Lambda Conversational Chatbot”** has been carried out by the students listed above under my guidance and supervision as part of the academic requirements of the Bachelor of Computer Applications programme.

To the best of my knowledge, the work presented in this report is based on the project activities carried out by the team. The report is submitted for academic evaluation.

**Project Guide:** ____________________  
**Head of Department:** ____________________  
**Date:** ____________________  
**Institution Seal:** ____________________

## Declaration

We declare that the project report entitled **“Hotel Elara — A Hotel Management Web Platform with an Amazon Lex and AWS Lambda Conversational Chatbot”** is a record of the project work carried out by our team under the guidance of [Guide Name]. The report has been prepared for academic evaluation. Sources, third-party services, frameworks and cloud services used in the project are to be acknowledged in the references section.

We understand that the final report must accurately distinguish between implemented, tested, partially integrated and proposed features.

**Team signatures:**  
1. ____________________  
2. ____________________  
3. ____________________  
4. ____________________  
5. ____________________  
6. ____________________

## Acknowledgement

We express our sincere gratitude to [Project Guide Name], the Department of Computer Applications and [Institution Name] for their guidance and support during the development of this project. We also acknowledge the documentation and developer resources provided by Amazon Web Services, the open-source communities behind React, Node.js and Express, and the maintainers of the libraries used in the application.

We thank our team members for their contribution to requirement analysis, interface design, backend development, cloud integration, testing and documentation.

## Abstract

Hotel Elara is a web-based hotel discovery and management platform designed to provide guests with a structured digital interface for exploring rooms, checking availability, managing reservations and obtaining hotel information. The project combines a React-based frontend with a Node.js and Express backend. Production application data is designed around an Amazon DynamoDB single-table model, while Amazon S3 is used for private room imagery and versioned website media. The backend provides authentication, booking workflows, administrative operations, content management and integrations with external service providers.

The central academic focus of the project is the integration of **Amazon Lex and AWS Lambda** to create a conversational hotel assistant named **Elaryn**. Amazon Lex is intended to identify user intents and collect required information through conversational slots. AWS Lambda performs hotel-specific fulfillment, such as reading room information and availability data, and returning a structured response. The website acts as the user-facing platform and the secure backend gateway. The chatbot is designed to complement—not replace—the authoritative booking workflow. Final room availability, pricing and booking confirmation remain server-side operations.

The project demonstrates the integration of web application development with AWS serverless services. It also provides a foundation for future features such as conversational dining orders and dietary-aware food recommendations. Those future capabilities require additional data, consent, validation and safety controls and are not claimed as current functionality.

**Keywords:** Amazon Lex, AWS Lambda, DynamoDB, Amazon S3, React, Node.js, Express, hotel management, chatbot, serverless computing.

## Preface

The college project assignment focuses on creating a conversational chatbot using Amazon Lex and AWS Lambda. The guided learning objectives include creating a Lex bot, configuring intents and sample utterances, connecting Lambda functions for dynamic fulfillment, testing the chatbot, and optionally integrating services such as DynamoDB or SNS.

The team selected the hotel domain because hotel guests commonly ask repeated questions about rooms, rates, availability, facilities, check-in/check-out and reservations. A standalone chatbot with static answers would not demonstrate a meaningful integration with a live application. Therefore, the team first developed Hotel Elara as a website and hotel management platform. The website provides the data, workflows and user interface that the chatbot can assist with.

The platform-first approach creates a clear separation of responsibilities: the website and Express API own business rules and authenticated operations; Amazon Lex handles conversational language understanding and dialog management; AWS Lambda performs the chatbot fulfillment logic; and DynamoDB stores the application's operational data.

This report is structured to explain the complete project, while giving special emphasis to the assigned Lex–Lambda integration. It records the platform architecture, requirements, database model, security design, testing approach, implementation status and future scope.

## Goal of the Project

The primary goal is to design and implement a hotel web platform with an AWS-powered conversational assistant that can answer common hotel questions and retrieve relevant information from the application's data store.

Specific goals:

1. Build a responsive hotel website for room discovery, hotel information and guest interaction.
2. Provide a backend API that validates requests and applies hotel business rules.
3. Store room, guest, reservation, content and authentication records in a persistent database.
4. Use Amazon Lex to recognise conversational intents and collect required information.
5. Use AWS Lambda to fulfil chatbot requests dynamically using hotel data.
6. Integrate the chatbot into the website through a secure backend endpoint.
7. Apply secure authentication, authorization, validation and transactional booking controls.
8. Evaluate the system through positive, negative, integration, usability and security testing.
9. Establish a modular foundation for future conversational booking and dining capabilities.

## Organisation of the Project

The project report is organised into the following chapters:

| Chapter | Content |
|---|---|
| 1. Introduction | Background, problem statement, objectives, scope and limitations |
| 2. Concept and Problem Analysis | Existing process, proposed solution, feasibility, LOC/KLOC and estimation |
| 3. Theoretical Background | MVC, web architecture, NoSQL, transactions, ACID, concurrency and serverless computing |
| 4. Software Requirements Specification | Functional/non-functional requirements, users, interfaces, constraints and use cases |
| 5. Design Solution and Methodology | Development methodology, architecture, design choices, file structure and technical solutions |
| 6. Source Code and AWS Connections | Important modules, Lex, Lambda, DynamoDB, S3, IAM and configuration |
| 7. Data Design | Logical relationships, DynamoDB keys, constraints, ER-style diagram and data-flow diagram |
| 8. Coding Standards and Assumptions | Code conventions, validation rules, assumptions and system boundaries |
| 9. Testing and Result Analysis | Test strategy, test cases, positive/negative testing and evidence |
| 10. Future Scope | Chat-based booking, dining orders and nutrition-aware recommendations |
| 11. Conclusion | Summary, learning outcomes and closing observations |
| References | Official documentation, standards and technical sources |
| Appendix | Glossary, test evidence, deployment checklist, sample conversations and supplementary material |

---

# CHAPTER 1 — INTRODUCTION

## 1.1 Introduction

The hospitality industry depends on timely communication between hotels and guests. Guests may need information about room categories, prices, availability, facilities, dining services, check-in policies and reservation status. When this information is distributed across telephone calls, messages and static website pages, users may need to navigate multiple channels to complete simple tasks.

Hotel Elara addresses this problem through a central web platform supported by a conversational assistant. The website presents hotel information and provides room and reservation workflows. The chatbot offers a natural-language interface for common queries and can retrieve selected hotel information through AWS services.

The application uses a client-server architecture. React renders the interface, Express provides REST APIs and domain logic, and DynamoDB stores persistent application records. The AWS chatbot path uses Amazon Lex V2 for intent recognition and dialog handling, and AWS Lambda for fulfillment.

## 1.2 Background

Traditional website navigation generally requires users to locate the correct page, understand available filters and complete forms. A conversational interface can reduce navigation effort by letting a user ask questions in ordinary language.

Amazon Lex provides conversational interfaces through intents, utterances, slots and dialog states. AWS Lambda can execute custom code when a Lex intent needs fulfillment. When connected to an application's database, Lambda can return contextual information rather than relying only on fixed responses.

In this project, the hotel website was built first so that the chatbot would have an actual application context and data source. The chatbot is therefore an assistant to the Hotel Elara platform, rather than an unrelated demonstration bot.

## 1.3 Problem Statement

Guests often have to browse multiple pages or contact hotel staff to obtain basic information. Static FAQ content cannot reliably answer date-dependent availability questions. A chatbot without a database connection may return generic responses that are not aligned with the hotel's current room inventory.

The project addresses the following problem:

**How can a hotel website provide a conversational interface that recognises guest requests, collects necessary details and retrieves relevant hotel information dynamically, while preserving the security and correctness of the existing booking system?**

The solution must avoid exposing private guest information, accepting unverified booking actions, or treating indicative chatbot results as confirmed reservations.

## 1.4 Objectives

### Primary objectives
- Develop a hotel website and management platform.
- Integrate Amazon Lex V2 with AWS Lambda.
- Retrieve room and hotel information dynamically from DynamoDB.
- Provide a user-friendly website chat interface.
- Maintain backend control over sensitive and transactional operations.

### Secondary objectives
- Provide secure guest and administrator authentication.
- Implement room inventory and booking management.
- Support media storage and controlled delivery.
- Support operational monitoring and error handling.
- Maintain maintainable modules and technical documentation.

## 1.5 Scope of the Project

### Included in the current platform
- Public hotel pages: home, rooms, room detail, about, dining and contact.
- Room listing, filters and availability checks.
- Guest registration, verification, login and account management.
- Booking creation, modification/cancellation controls and booking history.
- Admin functions for rooms, bookings, guests, content and reports.
- DynamoDB persistence and an in-memory development adapter.
- S3 room/public website media handling.
- Email provider integration and optional IndiaHost SMS OTP.
- Razorpay Standard Checkout in Test Mode.
- Health checks, structured logging and operational metrics.

### Chatbot scope
The Elaryn chatbot feature is maintained on a separate branch from the current main branch. The branch contains a React widget, Express chatbot route, Lex V2 runtime caller and Python Lambda fulfillment source. It is intended to cover:
- Greeting and fallback interactions.
- Room discovery and indicative room prices.
- Room availability conversations using dates and guest count.
- Hotel information and contact details.
- Published facility information.
- Booking and cancellation guidance that directs the user to authenticated website screens.
- Payment guidance that directs the user to secure website checkout.

### Excluded from current chatbot scope
- Creating, modifying or cancelling a reservation directly in chat.
- Revealing private booking history or guest records.
- Processing payment credentials in chat.
- Accepting passwords, OTPs, CVVs or UPI PINs.
- Placing food orders or making nutrition-based recommendations.

## 1.6 Limitations

1. Chatbot room rates are indicative; final prices must be recalculated by the website.
2. Final availability must be revalidated during the booking workflow.
3. The chatbot branch is not merged into main and requires its documented release checks.
4. Razorpay is configured for Test Mode only; live transactions are not supported.
5. Contact form validation does not currently imply email delivery.
6. SMS/email delivery depends on correctly configured third-party provider credentials.
7. Availability and feature content depend on the quality and completeness of database records.

---

# CHAPTER 2 — CONCEPT AND PROBLEM ANALYSIS

## 2.1 Existing System

In a conventional hotel information system, guests may browse static webpages, call reception or use a third-party booking portal. Basic information may be available online, but date-dependent room availability and reservation details require additional steps.

Common weaknesses:
- Repeated questions require staff time.
- Guests may not know which page contains the required information.
- Static FAQs cannot reliably query changing inventory.
- Separate tools can produce inconsistent information.
- A chatbot disconnected from the hotel database may provide outdated responses.

## 2.2 Proposed System

Hotel Elara combines a website, backend API, database and conversational interface.

The user may browse the website normally or ask Elaryn a question. Lex interprets the message and manages dialog slots. Lambda reads permitted hotel data and produces a fulfillment response. The website backend remains authoritative for all booking and account operations.

## 2.3 Feasibility Analysis

### Technical feasibility
The selected stack uses established technologies: React, Node.js, Express, DynamoDB, S3, Amazon Lex V2 and Lambda. The components communicate through HTTPS APIs and AWS service interfaces.

### Operational feasibility
Guests use a browser-based interface. Administrators use protected dashboard routes. The chatbot offers an additional interaction channel without removing the standard website workflow.

### Economic feasibility
The application can be developed using the team's existing computers and cloud resources. Actual AWS and third-party costs depend on usage, storage, region, provider plans and deployment configuration. No fixed cost should be stated without measurement.

### Schedule feasibility
The project is planned for 15 weeks, including requirement analysis, development, integration, testing and documentation. A 4.5-month ceiling is available if the college schedule or cloud integration requires additional time.

## 2.4 Project Duration and Work Breakdown

**Planned duration: 3 months and 15 days (15 weeks).**

| Phase | Duration | Main activities |
|---|---:|---|
| Requirement gathering and analysis | Week 1 | Scope, stakeholders, use cases, SRS |
| UI/UX and system design | Weeks 2–3 | Page flows, wireframes, architecture, data model |
| Frontend platform | Weeks 4–5 | React pages, navigation, room discovery |
| Backend and persistence | Weeks 6–8 | Express APIs, DynamoDB repository, auth and booking |
| Admin and media management | Weeks 9–10 | Admin workflows, S3 media, content |
| Lex bot development | Week 11 | Bot, locale, intents, utterances and slots |
| Lambda fulfillment | Week 12 | Data queries, validation, response payloads |
| Website chatbot integration | Week 13 | Widget, Express route, Lex runtime |
| Testing and security review | Week 14 | Positive/negative, integration, regression and fixes |
| Documentation and final demonstration | Week 15 | Report, diagrams, screenshots and presentation |

A contingency extension of up to 3 additional weeks may be used, keeping the total within approximately 4.5 months.

## 2.5 Manpower Requirement

**Team size: 6 persons.** Roles may overlap, but each work package should have one accountable owner.

| Member | Suggested responsibility | Deliverables |
|---|---|---|
| Member 1 | Project coordination and requirements | Scope, schedule, SRS, meeting records |
| Member 2 | UI/UX and React frontend | Public pages, responsive interface, chat widget |
| Member 3 | Backend/API development | Express routes, services, validation and authentication |
| Member 4 | Database and AWS infrastructure | DynamoDB design, S3, IAM, environment configuration |
| Member 5 | Amazon Lex and Lambda | Intents, slots, Lambda fulfillment and AWS tests |
| Member 6 | QA, integration and documentation | Test plan, regression, screenshots, report and diagrams |

Each member should understand the complete system and be able to explain the main integration flow during evaluation.

## 2.6 LOC and KLOC Estimation

LOC means Lines of Code. KLOC means thousands of lines of code.

The project repository should be measured using a source-code counter before the final report. Do not invent an LOC result or count dependencies, generated bundles, lock files and vendor code as project source.

Recommended measurement:
- Count first-party source files in `client/src`, `server/src` and `server/lambda`.
- Exclude `node_modules`, build output, generated files, lock files and copied libraries.
- Report production source LOC separately from tests and documentation.
- KLOC = LOC / 1,000.

**Estimation worksheet (fill with measured numbers):**

| Component | Actual LOC | KLOC |
|---|---:|---:|
| React frontend | [measure] | [LOC ÷ 1,000] |
| Express backend | [measure] | [LOC ÷ 1,000] |
| Lambda fulfillment | [measure] | [LOC ÷ 1,000] |
| Tests | [measure separately] | [LOC ÷ 1,000] |
| Total production source | [measure] | [LOC ÷ 1,000] |

A rough planning estimate is not a measured project result. Use the final repository snapshot and the same counting method for every component.

---

# CHAPTER 3 — THEORETICAL BACKGROUND

## 3.1 Client-Server Architecture

The client-server model separates the presentation layer from server-side processing. The browser sends requests to the Express API. The API validates inputs, applies business rules and communicates with repositories and external services. The server returns structured JSON responses.

Benefits:
- Centralised business logic.
- Easier security enforcement.
- Independent frontend and backend development.
- Reusable APIs for website and chatbot integrations.

## 3.2 MVC Architecture

MVC stands for Model–View–Controller.

- **Model:** Represents domain data and persistence operations.
- **View:** Displays pages and user interface.
- **Controller:** Receives a request, coordinates validation/service execution and returns a response.

In Hotel Elara, the React frontend acts as the presentation layer. Express route handlers/controllers and service modules coordinate requests. Repository implementations provide the persistence abstraction. This is an MVC-inspired layered architecture, not a strict textbook MVC implementation.

## 3.3 REST API

REST is an architectural style for networked applications. Hotel Elara uses HTTP methods such as GET, POST, PATCH, PUT and DELETE for resources and operations. JSON is used as the primary API data format. Server-side validation is performed before business operations.

## 3.4 Amazon Lex V2

Amazon Lex V2 is a conversational AI service for building bots. Important concepts:

- **Bot:** The conversational application.
- **Locale:** Language/locale configuration, such as `en_US`.
- **Intent:** The purpose of the user's message.
- **Sample utterance:** Example phrases used to recognise an intent.
- **Slot:** A value required to complete an intent, such as check-in date or guest count.
- **Prompt:** A message requesting a missing slot.
- **Fulfillment:** The action that completes an intent.
- **Session attributes:** State values carried through a conversation.
- **Fallback intent:** Handles messages that do not match another intent adequately.

Lex is responsible for recognising user intent and managing conversational dialog. Hotel-specific data retrieval and fulfillment are performed by Lambda.

## 3.5 AWS Lambda and Serverless Computing

AWS Lambda runs code in response to an event or service invocation without requiring the project team to manage a continuously running server for that function.

In the chatbot path, Lex invokes the Lambda fulfillment code hook. The Lambda handler validates the request context, reads permitted DynamoDB data and returns a Lex-compatible response.

Serverless benefits:
- Event-driven execution.
- Less server administration for the fulfillment component.
- Independent deployment of chatbot logic.
- Integration with IAM, DynamoDB and CloudWatch.

Lambda still requires correct timeout, memory, permissions, error handling and monitoring configuration.

## 3.6 DynamoDB and NoSQL Data Model

Amazon DynamoDB is a managed NoSQL key-value/document database. Hotel Elara uses a single-table design with:
- Partition key: `PK`
- Sort key: `SK`
- Global secondary indexes: `GSI1`, `GSI2`, `GSI3`

Instead of creating one SQL table for each entity, the application stores different item types in a common table using key prefixes. Access patterns determine partition and sort keys.

## 3.7 Database Transactions and Concurrency Control

A booking must not reserve a room-night that has already been held by another booking. The application uses DynamoDB conditional writes and transactions to create a pending booking and room-night holds atomically.

Concurrency control prevents two concurrent requests from claiming the same room-night. Conditional expressions test whether a key is absent or in a permitted state before an update is accepted.

## 3.8 ACID Properties

ACID describes four transaction properties:

- **Atomicity:** All parts of a transaction succeed or none are applied.
- **Consistency:** A transaction preserves the application's defined invariants.
- **Isolation:** Concurrent transactions should not produce invalid shared state.
- **Durability:** Committed data is persisted.

Hotel Elara applies transactional and conditional database operations to preserve reservation consistency. Payment confirmation is a separate controlled workflow: the server validates the payment signature and verifies the captured payment and order details before confirming a booking. The frontend callback alone is not trusted.

ACID does not mean that every external operation—such as Razorpay, email delivery and DynamoDB—forms one distributed ACID transaction. The system instead coordinates these operations using pending booking states, expiring holds and server-side verification.

## 3.9 Web Design and Responsive Interface

Responsive web design adapts layouts to desktop, tablet and mobile screens. The application uses React component-based rendering and a shared visual system. Layout, navigation, room cards, forms, status messages and admin tables are separated into reusable components.

## 3.10 Authentication and Authorization

Authentication verifies the identity of a user. Authorization determines what that user is allowed to do.

Hotel Elara distinguishes GUEST and ADMIN roles. The backend loads roles from stored account records. Protected routes and server-side middleware enforce permissions. Frontend route guards are not treated as the security boundary.

## 3.11 Object Storage and Media Delivery

Amazon S3 stores room images and website assets. The bucket is configured as private with public access blocking. The backend generates short-lived presigned URLs for authorised object access. Cloudinary is also used for profile-photo handling as documented in the repository.

## 3.12 Conversational State and Slot Filling

A conversational task may require more than one message. For example, availability search may need:
1. Check-in date.
2. Check-out date.
3. Number of guests.
4. Optional room preference.

Lex can elicit missing slots. Lambda validates values and retrieves matching records. Session attributes can retain relevant conversational state between turns. User-provided values must be validated and must not be treated as trusted database or authorization values.

---

# CHAPTER 4 — SOFTWARE REQUIREMENTS SPECIFICATION (SRS)

## 4.1 Purpose

This SRS defines the requirements of Hotel Elara and its conversational assistant. It provides a common reference for design, implementation, testing and evaluation.

## 4.2 Product Perspective

Hotel Elara consists of:
- React/Vite browser application.
- Node.js/Express REST API.
- DynamoDB persistence.
- S3 and Cloudinary media services.
- Email/SMS provider integrations.
- Razorpay Test Mode payment integration.
- Amazon Lex V2 and AWS Lambda chatbot feature.

The Lex–Lambda chatbot is maintained separately from the current main branch and must be considered a feature-branch implementation until the release conditions are met.

## 4.3 User Classes

| User class | Description |
|---|---|
| Visitor | Unauthenticated person browsing hotel content and rooms |
| Guest | Registered user who can manage their own account and bookings |
| Administrator | Authorised staff member managing rooms, bookings, guests and content |
| Chatbot user | Website visitor or guest interacting with Elaryn; authentication is optional for public hotel queries |
| System operator | Person responsible for cloud configuration, monitoring and release |

## 4.4 Operating Environment

- Modern web browser with JavaScript enabled.
- Node.js runtime for the Express API.
- React/Vite frontend build environment.
- AWS account with required IAM permissions.
- DynamoDB table and indexes.
- Private S3 bucket.
- Amazon Lex V2 bot and Lambda fulfillment function for chatbot operation.
- Email/SMS provider credentials where corresponding features are enabled.

## 4.5 Functional Requirements

### FR-01: Public website
The system shall display hotel information, navigation, room listings, room details, dining information, contact information and public content.

### FR-02: Room discovery
The system shall return active rooms and support supported filters such as category, guest capacity, maximum price, bed type, amenities and sorting.

### FR-03: Availability
The system shall check room-night records for a requested date range and shall not display an active reservation or unexpired hold as available.

### FR-04: Guest registration
The system shall create guest accounts and require verification of the selected primary contact channel before activation.

### FR-05: Guest login
The system shall support the implemented password and OTP login workflows and issue server-backed sessions.

### FR-06: Booking quote
The system shall calculate booking prices on the server using stored INR room rates and configured pricing rules.

### FR-07: Booking creation
The system shall create a pending booking and room-night holds using conditional transactional writes.

### FR-08: Payment verification
The system shall confirm a booking only after server-side verification of a captured Razorpay Test Mode payment that matches the stored order, amount and currency.

### FR-09: Booking management
The system shall allow authenticated guests to view and manage only their own bookings, subject to booking state and cancellation rules.

### FR-10: Administration
The system shall provide authorised administrators with room, booking, guest, content and operational management functions.

### FR-11: Media management
The system shall validate uploaded images and store permitted media through configured storage providers.

### FR-12: Content management
The system shall allow administrators to create, update, publish, unpublish, archive and restore editorial content according to the CMS workflow.

### FR-13: Chatbot input
The chatbot interface shall accept a text message and a validated session identifier and submit it to the Express chatbot endpoint.

### FR-14: Intent recognition
Amazon Lex shall identify supported intents and manage required slots.

### FR-15: Lambda fulfillment
AWS Lambda shall process Lex fulfillment requests and retrieve permitted room and published facility data from DynamoDB.

### FR-16: Chat response
The backend shall return the selected chatbot response fields to the browser after correlating the fulfillment response with the current request turn.

### FR-17: Chatbot security boundary
The chatbot shall not expose private guest records or directly confirm, modify or cancel a booking. Sensitive actions shall direct the user to the authenticated website flow.

### FR-18: Monitoring
The system shall expose health/readiness endpoints and produce structured operational logs.

## 4.6 Non-Functional Requirements

### Performance
- Common pages and API requests should respond within an acceptable time under expected academic demonstration load.
- Date availability operations should query relevant room-night keys instead of scanning the entire database.
- Chatbot response time depends on Lex, Lambda and database response times.

### Reliability
- The API shall return structured errors.
- Unprocessed database reads shall not be interpreted as room availability.
- Failed or expired payment holds shall not become confirmed reservations.

### Security
- Use HTTPS in hosted deployments.
- Keep secrets server-side.
- Use least-privilege IAM.
- Validate all user input.
- Enforce authentication and authorization in the backend.
- Protect state-changing requests with trusted-origin and CSRF checks where required.
- Avoid logging passwords, OTPs, session cookies, payment secrets or unnecessary guest personal data.

### Usability
- The interface shall provide clear navigation, form labels, validation messages and responsive layouts.
- The chatbot shall ask for missing information instead of returning unsupported answers.

### Maintainability
- Keep routes, services, repositories and validators separated.
- Reuse common API clients and UI components.
- Maintain documentation and automated tests.

### Scalability
- DynamoDB on-demand capacity is used by the infrastructure template.
- S3 provides object storage independent of application server disk.
- Lambda can be invoked by Lex without a separately managed chatbot server.

### Portability
- The repository supports a development-only in-memory data adapter.
- Production persistence is DynamoDB; a relational SQL schema is not the current database implementation.

## 4.7 External Interface Requirements

### User interface
The system provides public, guest and admin interfaces through web browsers. The chatbot widget is intended to appear on public website pages.

### Software interfaces
- React to Express: HTTPS REST API and JSON.
- Express to DynamoDB: AWS SDK for JavaScript.
- Express to S3: AWS SDK for JavaScript and presigned URL generation.
- Express to email/SMS providers: provider adapters.
- Express to Lex: signed Lex V2 Runtime `RecognizeText` request.
- Lex to Lambda: fulfillment code hook.
- Lambda to DynamoDB: read-only query operations for chatbot data.

### Communication interfaces
HTTPS is used for browser-to-server communication and AWS service APIs. Server-side AWS calls use configured credentials/roles and signed requests.

## 4.8 Hardware Requirements

- Development computer with a modern operating system.
- Internet access.
- Modern browser.
- No dedicated local server hardware is required for the cloud-hosted application.
- For local development, sufficient memory and storage to run Node.js, Vite and project dependencies.

## 4.9 Software Requirements

| Software / Service | Purpose |
|---|---|
| Node.js and npm | Backend runtime and package management |
| React and Vite | Frontend development/build |
| Express | REST API |
| Amazon DynamoDB | Application persistence |
| Amazon S3 | Room and website media |
| Amazon Lex V2 | Intent recognition and dialog |
| AWS Lambda | Chatbot fulfillment |
| AWS IAM | Service permissions and trust boundaries |
| Amazon CloudWatch | Lambda logs and operational diagnostics |
| Razorpay Test Mode | Demonstration payment workflow |
| Nodemailer with SES/Brevo | Email delivery adapter |
| IndiaHost | Optional mobile OTP adapter |
| Git and GitHub | Version control and collaboration |
| VS Code or equivalent | Development environment |

## 4.10 Use Cases

| Actor | Use case | Result |
|---|---|---|
| Visitor | Browse rooms | Active room catalog is displayed |
| Visitor | Ask chatbot about rooms | Lex recognises intent; Lambda returns room information |
| Visitor | Ask availability | Lex collects dates/guests; Lambda returns indicative availability |
| Visitor | Ask check-in time | Chatbot returns configured hotel information |
| Guest | Register and verify | Guest account becomes eligible for activation |
| Guest | Book a room | Backend creates pending booking and payment hold |
| Guest | Manage booking | Guest account APIs verify ownership and state |
| Admin | Manage rooms | Room inventory is created/updated/archived |
| Admin | Manage bookings | Admin can review and perform allowed transitions |
| Admin | Publish hotel content | Published content becomes available to public queries |

## 4.11 Constraints

- All booking prices must be calculated by the server.
- Room rates must be explicitly stored in INR for checkout.
- Razorpay live mode is not supported.
- DynamoDB TTL is cleanup assistance, not an authorization or availability decision.
- Chatbot data retrieval is read-only.
- Branch-only chatbot code is not part of the main release until merged and deployed.

---

# CHAPTER 5 — DESIGN SOLUTION AND METHODOLOGY

## 5.1 Development Methodology

An iterative and incremental development methodology is used. The system is divided into modules and delivered in phases. Each phase is reviewed and tested before the next integration step.

### Stages
1. Requirement gathering and scope definition.
2. Analysis of user journeys and hotel workflows.
3. UI, architecture and database design.
4. Frontend implementation.
5. Backend/API and persistence implementation.
6. AWS storage and identity integration.
7. Lex intent and dialog design.
8. Lambda fulfillment and database integration.
9. Website chat integration.
10. Testing, issue resolution and documentation.

The method supports continuous feedback and reduces the risk of leaving the AWS integration until the final week.

## 5.2 System Design Architecture

### Overall platform

```mermaid
flowchart TB
  Visitor[Visitor / Guest] --> Browser[React + Vite Website]
  Admin[Administrator] --> Browser
  Browser -->|HTTPS + JSON| API[Node.js / Express API]
  API --> Auth[Authentication / OTP / Session]
  API --> Services[Room / Booking / Content / Admin Services]
  Services --> Repo[Repository Layer]
  Repo --> DDB[(Amazon DynamoDB)]
  API --> S3[(Private Amazon S3)]
  API --> Cloudinary[Cloudinary Profile Images]
  API --> Email[SES / Brevo Email]
  API --> SMS[IndiaHost SMS]
  API --> Pay[Razorpay Test Mode]
```

### Chatbot integration architecture

```mermaid
flowchart TB
  User[Website Visitor / Guest] --> Widget[React Elaryn Chat Widget]
  Widget -->|POST /api/chatbot/messages| Express[Express Chatbot Route]
  Express -->|Signed RecognizeText request| Lex[Amazon Lex V2]
  Lex -->|Fulfillment Code Hook| Lambda[AWS Lambda Python]
  Lambda -->|Read-only queries| DDB[(DynamoDB hotel-elara-main)]
  Lambda --> Lex
  Lex --> Express
  Express --> Widget
```

**Regional design:** the repository chatbot notes configure Lex in `us-east-1` and hotel DynamoDB data in `ap-south-1`. The application database region must not be changed simply because Lex is configured in another region.

## 5.3 Core Technical Solutions

### Repository pattern
The application uses a repository abstraction to separate domain services from persistence. The DynamoDB repository is used for persistent operation; the memory repository is for local development/testing only.

### Room-night reservation
Each room-night is represented by a reservation record. Pending payment holds block availability until confirmed, released or expired.

### Payment safety
The browser callback is not proof of payment. The server independently verifies the payment and stored booking details before changing the reservation state.

### Chatbot security
The browser sends text to Express. Express applies trusted-origin and rate-limit controls, optionally identifies the guest session and sends the text to Lex using server credentials. The browser does not call Lex or Lambda directly.

### Read-only chatbot fulfillment
Lambda queries active rooms and room-night records and may read published facilities. It has no booking-write or payment permissions. Final booking validation always uses the main website APIs.

## 5.4 Chatbot Intent Design

The chatbot branch documentation describes 11 custom intents. Intent names should be copied from the final Lex bot export and verified in the Lex console before the report is printed. Intended conversational categories include:

| Intent category | Example utterances | Required information / output |
|---|---|---|
| Greeting | “Hello”, “Hi there” | Greeting and suggestions |
| Room discovery | “Show me rooms”, “What rooms do you have?” | Matching active rooms |
| Room availability | “Is a room free next week?” | Check-in, check-out, guest count |
| Room price | “What is the room price?” | Indicative room rate |
| Reservation assistance | “I want to reserve a room” | Dates, guest count, room category; directs to website |
| Booking management | “Help me manage my booking” | Login guidance |
| Cancellation guidance | “I need to cancel” | Secure account route and policy guidance |
| Facility information | “Does the hotel have a pool?” | Published facility record |
| Hotel information | “What time is check-in?” | Hotel profile information |
| Payment help | “How do I pay?” | Safe Test Mode checkout guidance |
| Concierge support / fallback | “I need help” | Contact details or fallback suggestions |

**Important:** Do not claim all intents are active in main. This table describes the chatbot feature branch design.

## 5.5 Slot Design

| Slot | Purpose | Validation |
|---|---|---|
| CheckInDate | Guest's arrival date | Must be a valid future date |
| CheckOutDate | Guest's departure date | Must be later than check-in |
| NumberOfGuests | Number of occupants | Integer 1–12 and must fit room capacity |
| RoomCategory | Preferred room type | Must match supported room category |
| BedType | Preferred bed | Must match available values |
| MaxNightlyBudget | Optional budget | Numeric and non-negative |
| FacilityTopic | Facility subject | Normalised topic text |
| HotelTopic | Hotel information subject | Supported information category |
| BookingAction | Requested management guidance | Allowlisted action |

The precise slot names and required/optional status must be reconciled with the actual Lex bot export before final submission.

## 5.6 Lex-to-Lambda Interaction

1. User enters a message in the React widget.
2. Widget sends a session identifier and message to Express.
3. Express validates the payload and applies route middleware.
4. Express signs and sends a Lex V2 Runtime request.
5. Lex identifies an intent and collects any required slots.
6. Lex invokes Lambda fulfillment.
7. Lambda validates slots and performs permitted read-only queries.
8. Lambda returns a Lex-compatible fulfillment result and session attributes.
9. Express extracts the response correlated to the current turn.
10. React renders the response and room/facility cards where supplied.

## 5.7 Development and Deployment Method

### Local development
- Install dependencies with npm.
- Configure local environment files.
- Use the memory repository for isolated frontend/API development.
- Use AWS SSO/default credential chain for AWS-backed local integration.
- Run tests, lint and production build.

### AWS resources
- DynamoDB table with GSI1, GSI2 and GSI3.
- Private S3 bucket with public access blocked, encryption and versioning.
- Lex V2 bot and published test alias.
- Python Lambda fulfillment function.
- Separate IAM roles/policies for Lex invocation, Lambda database reads and Express Lex Runtime access.
- CloudWatch log group for Lambda diagnostics.

The checked-in CloudFormation template provisions DynamoDB and S3. It does not by itself deploy every application runtime, email, SMS, payment or chatbot resource.

## 5.8 Project File Structure

The following is a simplified view of key first-party files. The exact current tree is available in GitHub.

```text
AWS-hotel-elara/
├── client/
│   ├── src/
│   │   ├── components/
│   │   │   ├── account/
│   │   │   ├── admin/
│   │   │   ├── booking/
│   │   │   ├── common/
│   │   │   ├── layout/
│   │   │   ├── navigation/
│   │   │   └── rooms/
│   │   ├── layouts/
│   │   ├── pages/
│   │   │   ├── admin/
│   │   │   ├── auth/
│   │   │   ├── booking/
│   │   │   └── public/
│   │   ├── services/
│   │   ├── context/
│   │   └── assets/
│   ├── package.json
│   └── .env.example
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── observability/
│   │   ├── repositories/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   └── validators/
│   ├── lambda/
│   │   └── chatbot-fulfillment/
│   │       ├── index.py
│   │       └── test_handler.py
│   ├── tests/
│   ├── scripts/
│   ├── package.json
│   └── .env.example
├── docs/
│   ├── api/
│   ├── architecture/
│   ├── aws/
│   ├── chatbot/
│   ├── database/
│   └── operations/
├── .github/
├── package.json
└── README.md
```

**Note:** The Lex chatbot widget, Express chatbot route and Lambda fulfillment code are found on `feature/elaryn-2-chatbot`; their presence in a feature-branch tree should not be mistaken for inclusion in main.

## 5.9 User Interface Design

The interface follows a premium boutique-hotel visual direction:
- Ivory and warm cream surfaces.
- Deep forest-green navigation and primary actions.
- Muted gold details.
- Editorial serif headings with sans-serif body text.
- Room photography and responsive room cards.
- Consistent form controls, validation states and accessible labels.

[Insert screenshot: Home page]  
[Insert screenshot: Room listing and filters]  
[Insert screenshot: Room details]  
[Insert screenshot: Guest account]  
[Insert screenshot: Admin dashboard]  
[Insert screenshot: Elaryn chat widget — feature branch]

---

# CHAPTER 6 — SOURCE CODE AND AWS CONNECTIONS

## 6.1 Frontend Main Features

The React application is responsible for:
- Public hotel content and navigation.
- Room catalogue, search filters and room detail views.
- Guest registration, login and account screens.
- Booking forms and booking history.
- Administrative pages and operational dashboards.
- Shared API client and session-aware interactions.

The frontend should not calculate authoritative booking totals or perform database writes directly.

## 6.2 Backend Main Features

The Express backend provides:
- Request routing and JSON response format.
- Zod validation.
- Authentication and role authorization.
- Room and availability services.
- Booking and payment workflow.
- Admin and editorial content operations.
- S3 and Cloudinary media operations.
- Email/SMS provider adapters.
- Health checks, request IDs, structured logs and metrics.

## 6.3 Amazon DynamoDB Connection

The production repository uses the AWS SDK for JavaScript v3. The repository selects DynamoDB when `DATA_STORE=dynamodb`. The application uses the standard AWS credential provider chain; credentials should not be hard-coded into source files.

Important environment variables:
- `AWS_REGION`
- `DYNAMODB_TABLE_NAME`
- `DYNAMODB_ROOMS_INDEX`
- `DYNAMODB_GUEST_BOOKINGS_INDEX`
- `DYNAMODB_ADMIN_BOOKINGS_INDEX`
- `DYNAMODB_PAYMENT_ORDERS_INDEX`

## 6.4 Amazon S3 Connection

S3 is used for:
- Room-image uploads.
- Versioned public website assets.
- Private storage with public access blocked.
- Short-lived presigned URLs to deliver permitted objects.

Important variables:
- `S3_BUCKET_NAME`
- `S3_UPLOAD_MAX_BYTES`
- `S3_PUBLIC_ASSET_PREFIX`
- `S3_PUBLIC_ASSET_VERSION`
- `S3_PRESIGNED_URL_TTL_SECONDS`

## 6.5 Amazon Lex V2 Connection

The chatbot feature branch contains an Express Lex Runtime adapter that signs a `RecognizeText` request using AWS Signature Version 4. The server configuration includes:

```dotenv
LEX_REGION=us-east-1
LEX_BOT_ID=<configured-bot-id>
LEX_BOT_ALIAS_ID=<published-test-alias-id>
LEX_LOCALE_ID=en_US
```

The browser must not receive Lex credentials or IAM secrets. Only the Express server calls the Lex Runtime endpoint.

## 6.6 AWS Lambda Fulfillment

The chatbot branch provides a Python 3.12 Lambda handler. Its documented responsibilities are:
- Parse Lex intent, slots, session attributes and request attributes.
- Validate date and guest-count values.
- Query active room inventory.
- Check room-night reservation/hold status.
- Query published facility information.
- Return a structured response through Lex session attributes.

The Lambda execution role is designed for read-only hotel-data queries and CloudWatch logging. It does not need booking-write, payment or guest-account permissions.

## 6.7 Amazon SNS — Optional Extension

SNS is mentioned by the college as an optional service for messaging. The current application documentation describes IndiaHost for SMS OTP and SES/Brevo for email. SNS notifications are not to be described as implemented unless an actual SNS topic, subscription and publishing path are configured and tested.

A possible future use is sending booking notifications or operational alerts through an SNS topic, subject to consent, delivery configuration and monitoring.

## 6.8 IAM and Security

The system should apply least privilege:
- Express runtime identity: only required DynamoDB/S3 actions and Lex `RecognizeText` permission when chatbot is enabled.
- Lambda execution role: only read access to the chatbot's required DynamoDB partitions/index and log-writing permissions.
- Lex resource permission: allow invocation from the intended Lex bot alias only.
- No AWS access keys in frontend variables.
- Use role/federated credentials for hosted runtimes where supported.

## 6.9 Environment Variable Reference

The following is a **purpose summary**, not a replacement for the checked-in example files. Actual secret values must never be copied into the report.

| Variable group | Important names | Purpose |
|---|---|---|
| Server runtime | PORT, NODE_ENV, CLIENT_ORIGINS | HTTP port, runtime mode and allowed origins |
| Data store | DATA_STORE, AWS_REGION, DYNAMODB_TABLE_NAME | Persistence and AWS region |
| DynamoDB indexes | DYNAMODB_ROOMS_INDEX, DYNAMODB_GUEST_BOOKINGS_INDEX, DYNAMODB_ADMIN_BOOKINGS_INDEX, DYNAMODB_PAYMENT_ORDERS_INDEX | Query indexes |
| Authentication | AUTH_HMAC_SECRET, AUTH_SESSION_TTL_SECONDS, AUTH_OTP_TTL_SECONDS, AUTH_OTP_MAX_ATTEMPTS | Session and OTP configuration |
| Admin bootstrap | ADMIN_BOOTSTRAP_TOKEN | One-time first-admin setup |
| Email | EMAIL_PROVIDER, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, BREVO_API_KEY, SMTP_FROM | Email provider and sender |
| SMS | INDIAHOST_OTP_API_URL, INDIAHOST_OTP_USERNAME, INDIAHOST_OTP_KEY | SMS OTP adapter |
| S3 | S3_BUCKET_NAME, S3_UPLOAD_MAX_BYTES, S3_PUBLIC_ASSET_VERSION | Object storage configuration |
| Cloudinary | CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET | Profile photo provider |
| Payments | PAYMENT_MODE, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET | Test Mode checkout |
| Lex | LEX_REGION, LEX_BOT_ID, LEX_BOT_ALIAS_ID, LEX_LOCALE_ID | Lex Runtime target |
| Observability | OBSERVABILITY_ENABLED, OBSERVABILITY_METRICS_ENABLED, OBSERVABILITY_ALERTS_ENABLED | Operational telemetry |

Frontend variables are prefixed with `VITE_` and are bundled into browser code. Only public configuration belongs there. Never put AWS credentials, payment secrets, SMTP/SMS keys, session secrets or HMAC secrets in `VITE_*` variables.

---

# CHAPTER 7 — DATA DESIGN

## 7.1 Database Design Approach

Hotel Elara uses Amazon DynamoDB single-table design in production. The table is named `hotel-elara-main` in the repository configuration. The design uses a composite primary key and three global secondary indexes.

This is a logical entity model implemented using NoSQL item patterns. It is not a normalised SQL relational schema and does not enforce SQL foreign keys.

## 7.2 Database Table Information and Purpose

The following table summarises the logical record types stored in DynamoDB. Several record types share the same physical DynamoDB table.

| Logical entity / item type | Key pattern | Purpose |
|---|---|---|
| Room | `PK=ROOM#<roomId>, SK=META` | Room description, price, status, capacity and image metadata |
| Booking | `PK=BOOKING#<bookingId>, SK=META` | Guest, dates, room snapshot, price, status, payment and timeline |
| Room-night reservation | `PK=ROOM#<roomId>, SK=NIGHT#YYYY-MM-DD` | Prevents double reservation for a specific night |
| User | `PK=USER#<userId>, SK=META` | Profile, role, verification state and password hash |
| Contact uniqueness | `PK=UNIQUE#EMAIL#<hash>` or `UNIQUE#PHONE#<hash>` | Enforces uniqueness of user contact identifiers |
| OTP challenge | `PK=OTP#<userId>, SK=<purpose>#<channel>` | Short-lived verification challenges |
| Session | `PK=SESSION#<tokenHash>, SK=META` | Server-side session and revocation state |
| Editorial content | `PK=CONTENT#<type>#<contentId>, SK=META` | Published hotel content, dining, gallery, testimonials and settings |
| Content slug lock | `PK=UNIQUE#CONTENT_SLUG#<type>#<slug>, SK=LOCK` | Prevents duplicate content slugs |
| Content asset metadata | `PK=CONTENT_ASSET#<assetId>, SK=META` | Links S3 asset key to its content owner |
| Audit log | `PK=AUDIT#<entityType>#<entityId>` | Tracks administrative/system actions |
| Payment-order lookup | `PK=PAYMENT_ORDER#<orderId>, SK=BOOKING#<bookingId>` | Supports payment order lookup and retries |
| Razorpay webhook event | `PK=RAZORPAY_EVENT#<eventId>, SK=META` | Deduplicates webhook events |
| Admin bootstrap marker | `PK=SYSTEM#AUTH, SK=ADMIN_BOOTSTRAP` | Ensures first-admin bootstrap is one-time |

The table above describes logical record types. The exact attributes and access patterns are defined in [database/schema.md](./database/schema.md).

## 7.3 Global Secondary Indexes

| Index | Partition/sort keys | Purpose |
|---|---|---|
| GSI1 | GSI1PK / GSI1SK | Room catalog, guest booking history and published editorial content |
| GSI2 | GSI2PK / GSI2SK | Admin booking and guest/audit list queries |
| GSI3 | GSI3PK / GSI3SK | Payment-order lookup and audit lookup by actor |

The base table uses `PK` and `SK`. The index keys are included only on items that need those access patterns.

## 7.4 Logical Database Relationships

The key logical relationships are:
- One guest may have many bookings.
- A booking may reserve one or more rooms.
- A booking has one or more occupied room-nights per room.
- A room may have multiple images.
- A content record may reference one or more media assets.
- A user may have multiple OTP challenges and sessions over time.
- A booking may have payment orders and webhook events associated with its payment lifecycle.

These relationships are represented through identifiers and key patterns rather than relational foreign-key constraints.

## 7.5 ER-Style Logical Diagram

The following is a logical relationship diagram for explanation. It does not imply that DynamoDB stores separate SQL tables.

```mermaid
erDiagram
  USER ||--o{ BOOKING : places
  ROOM ||--o{ ROOM_NIGHT : reserved_as
  BOOKING ||--|{ ROOM_NIGHT : holds
  BOOKING ||--o{ PAYMENT_ORDER : references
  BOOKING ||--o{ PAYMENT_EVENT : receives
  ROOM ||--o{ ROOM_IMAGE : has
  CONTENT ||--o{ CONTENT_ASSET : references
  USER ||--o{ OTP_CHALLENGE : verifies
  USER ||--o{ SESSION : owns
  USER ||--o{ AUDIT_LOG : actor
```

## 7.6 DynamoDB Key Design Diagram

```text
hotel-elara-main
|
+-- PK=ROOM#<roomId>
|   +-- SK=META
|   +-- SK=NIGHT#2027-06-10
|   +-- SK=NIGHT#2027-06-11
|
+-- PK=BOOKING#<bookingId>
|   +-- SK=META
|
+-- PK=USER#<userId>
|   +-- SK=META
|
+-- PK=OTP#<userId>
|   +-- SK=registration#email
|
+-- PK=SESSION#<session-token-hash>
|   +-- SK=META
|
+-- PK=CONTENT#<contentType>#<contentId>
|   +-- SK=META
|
+-- PK=AUDIT#<entityType>#<entityId>
|   +-- SK=<timestamp>#<auditId>
```

## 7.7 Key Database Constraints

- Room IDs and booking IDs must be unique.
- Only active rooms may be booked.
- A room-night may have one active reservation/hold at a time.
- Booking check-in must be a future date and check-out must be later.
- Checkout is exclusive; it is not reserved as an occupied night.
- Guest count must fit room capacity.
- Prices must be calculated server-side.
- Checkout currency must be explicitly INR for the current payment workflow.
- A booking cannot be confirmed without a server-verified captured payment in Test Mode.
- Guest booking reads must verify ownership.
- Only an authenticated administrator may perform protected admin operations.
- OTPs and sessions expire according to server-side timestamps; DynamoDB TTL is eventual cleanup only.
- Content slugs must be unique within their content type.
- Conditional writes and transactions are used to prevent conflicting updates.

## 7.8 Database Transaction Lifecycle

```mermaid
flowchart TD
  Start[Guest selects room and dates] --> Validate[Validate dates, guests and room]
  Validate --> Quote[Calculate server-side quote]
  Quote --> Hold[Transactional pending booking + room-night holds]
  Hold --> Payment[Create Razorpay Test Mode order]
  Payment --> Verify[Server verifies captured payment]
  Verify -->|Valid| Confirm[Transaction: booking CONFIRMED, holds ACTIVE]
  Verify -->|Failed / expired| Release[Booking EXPIRED or CANCELLED, holds RELEASED]
  Confirm --> End[Confirmation displayed]
  Release --> Retry[Guest may start a new booking]
```

The actual application ordering and error compensation should be confirmed against the current payment service implementation before describing edge cases in more detail.

## 7.9 Data Flow Diagram

### Level 0 — Context Diagram

```mermaid
flowchart LR
  Guest[Guest] -->|Search / account / booking / chat| System[Hotel Elara System]
  Admin[Administrator] -->|Inventory / booking / content management| System
  System -->|Hotel information / status / booking result| Guest
  System -->|Dashboard / operation results| Admin
  System <--> DB[(DynamoDB)]
  System <--> Media[(S3 / Cloudinary)]
  System <--> Providers[Email / SMS / Razorpay]
  System <--> Lex[Amazon Lex]
  Lex <--> Lambda[AWS Lambda]
  Lambda <--> DB
```

### Level 1 — Chatbot Data Flow

```mermaid
flowchart TD
  User[User message] --> UI[React chat widget]
  UI --> API[Express chatbot endpoint]
  API --> Validate[Validate payload / origin / rate]
  Validate --> Lex[Lex RecognizeText]
  Lex --> Intent[Intent and slot processing]
  Intent --> Lambda[Lambda fulfillment]
  Lambda --> Query[Read room / reservation / facility data]
  Query --> DDB[(DynamoDB)]
  DDB --> Result[Construct response payload]
  Result --> Lex
  Lex --> API
  API --> UI
  UI --> User
```

## 7.10 Image and Media Asset Information and Purpose

| Asset category | Storage / source | Purpose | Access approach |
|---|---|---|---|
| Hotel hero images | Local Vite assets and optionally versioned S3 public prefix | Homepage visual identity | Bundled local assets or approved public asset URL |
| Room images | Private S3; legacy local paths supported; Cloudinary records may also exist | Room cards and detail gallery | Short-lived S3 presigned URL or provider URL |
| Editorial content images | S3 public content prefix | Dining, gallery and published content | Metadata in DynamoDB and safe public asset delivery |
| Guest profile photos | Cloudinary | User profile display | Authenticated upload/update/delete workflow |
| Chat room cards | Existing room image reference/URL from API | Visual room suggestions | Must use approved image presentation path |
| Test screenshots | Report/appendix only | Evidence of manual and integration tests | Stored in report evidence folder/repository only if permitted |

Images are not the primary system database. DynamoDB stores relevant metadata and object references; the actual media bytes are stored in object storage or bundled assets.

---

# CHAPTER 8 — CODING STANDARDS AND ASSUMPTIONS

## 8.1 Coding Standards Followed

### JavaScript
- Use ES module imports and exports.
- Use descriptive variable and function names.
- Prefer small reusable functions.
- Handle asynchronous operations with async/await.
- Avoid exposing internal exception details to clients.
- Keep business logic in services rather than duplicating it in UI components.

### React
- Build reusable functional components.
- Keep state local where practical and use context for shared session/application state.
- Use accessible labels and semantic controls.
- Provide loading, error and empty states.
- Avoid placing secrets or authoritative calculations in browser code.

### Node.js / Express
- Keep route handlers focused on HTTP concerns.
- Validate external input with schemas.
- Apply authentication and authorization middleware.
- Use consistent response/error formats.
- Use a repository abstraction for persistence.
- Log request IDs and safe diagnostic metadata.

### Python Lambda
- Keep the handler focused on Lex event/response translation.
- Validate slot and session inputs.
- Limit database permissions to required read operations.
- Avoid logging guest data, raw messages or secrets.
- Return a controlled fallback response when a dependency fails.

### Git and documentation
- Use meaningful commit messages.
- Review changes before merging.
- Do not commit environment secrets.
- Keep API documentation aligned with route implementation.
- Record which features are merged, tested and deployed.

## 8.2 System Assumptions

1. Users have internet connectivity and a modern browser.
2. Hotel room and content records are maintained by authorised administrators.
3. The configured hotel profile contains correct contact and check-in/check-out information.
4. Dates are exchanged using ISO format in the website API.
5. Final booking operations always pass through the Express backend.
6. AWS resources and credentials are configured by an authorised operator.
7. The Lex bot locale supports the intended language and phrases.
8. Users understand that chatbot rate and availability information is indicative until confirmed in the website booking flow.
9. The current payment implementation is for Test Mode demonstration only.
10. The development memory repository is never used for production reservations.

## 8.3 Constraints and Dependencies

- Amazon Lex and Lambda require correct regional configuration and service permissions.
- Lambda requires read access to the correct DynamoDB table/index.
- Express requires Lex Runtime permission to invoke the intended alias.
- Third-party email/SMS and payment providers require separate accounts and credentials.
- Provider acceptance is not the same as guaranteed delivery or settlement.
- Cloud deployment configuration may differ from local development configuration.

## 8.4 Error Handling

Errors are mapped to a consistent API structure. Validation errors return field-level messages where applicable. Authentication failures, permission errors, conflicts, missing resources and provider failures use appropriate HTTP statuses. Internal stack traces are logged server-side and are not returned to guests.

---

# CHAPTER 9 — TESTING AND RESULT ANALYSIS

## 9.1 Testing Objectives

Testing is performed to verify that:
- The website works across supported screen sizes.
- API validation rejects malformed input.
- Users cannot access another guest's private information.
- Booking transactions prevent double reservation.
- Payment confirmation requires server verification.
- Lex intents and slots behave as expected.
- Lambda returns valid and safe fulfillment results.
- The website integration displays backend responses correctly.

## 9.2 Types of Testing

| Testing type | Purpose |
|---|---|
| Unit testing | Verify isolated services, validators and utilities |
| Integration testing | Verify route, repository, AWS and provider interactions |
| System testing | Verify complete platform workflows |
| Positive testing | Confirm valid inputs and supported flows work |
| Negative testing | Confirm invalid inputs and unauthorised actions are rejected |
| Regression testing | Ensure changes do not break existing features |
| UI testing | Check layout, controls, forms and responsive behaviour |
| Compatibility testing | Check supported browsers and screen sizes |
| Performance testing | Evaluate response times under expected load |
| Security testing | Review authentication, authorization, input validation and secrets |
| User acceptance testing | Confirm workflows meet stakeholder expectations |
| Chatbot conversation testing | Check intent recognition, slot elicitation and fallback behaviour |

## 9.3 Positive Test Cases

| Test ID | Test scenario | Expected result |
|---|---|---|
| PT-01 | Open homepage | Homepage loads correctly |
| PT-02 | Browse active rooms | Active room records are displayed |
| PT-03 | Filter by room category | Matching rooms are displayed |
| PT-04 | Submit valid registration | Account and verification flow starts |
| PT-05 | Verify valid OTP | Contact verification succeeds |
| PT-06 | Sign in with valid credentials | Session is established |
| PT-07 | Request a valid room quote | Server returns calculated quote |
| PT-08 | Complete valid Test Mode payment | Server verifies and confirms booking |
| PT-09 | Open guest booking history | Own bookings are displayed |
| PT-10 | Admin updates a room | Updated room information is stored |
| PT-11 | Upload valid room image | Asset is stored and image reference returned |
| PT-12 | Ask chatbot “Show me rooms” | Matching room cards are returned |
| PT-13 | Ask chatbot for availability and provide valid dates | Lambda returns matching date-specific room availability |
| PT-14 | Ask check-in/check-out question | Hotel profile information is returned |
| PT-15 | Ask about a published facility | Published facility content is returned |

## 9.4 Negative Test Cases

| Test ID | Test scenario | Expected result |
|---|---|---|
| NT-01 | Submit registration with malformed email | Validation error |
| NT-02 | Submit invalid/expired OTP | Verification rejected |
| NT-03 | Sign in with incorrect password | Authentication rejected |
| NT-04 | Access admin route as guest | HTTP 401/403 |
| NT-05 | Request another guest's booking | Booking not disclosed |
| NT-06 | Request checkout before check-in | Date validation error |
| NT-07 | Request a room beyond capacity | Unavailable/capacity error |
| NT-08 | Two users hold the same room-night | Only one transaction succeeds |
| NT-09 | Attempt confirmation without verified payment | Booking remains unconfirmed |
| NT-10 | Upload unsupported file type | Upload rejected |
| NT-11 | Send malformed chatbot session ID | Request rejected |
| NT-12 | Send empty or over-limit chatbot text | Request rejected |
| NT-13 | Lambda cannot access DynamoDB | Controlled chatbot error/fallback |
| NT-14 | Ask for private booking details without login | Login guidance; no private data |
| NT-15 | Send payment credentials in chat | Chatbot must not request or process sensitive credentials |

## 9.5 Manual Testing Evidence

Insert genuine screenshots in this section. Each screenshot must include a test ID and a brief description.

| Evidence ID | Screenshot to insert | Description |
|---|---|---|
| E-01 | Homepage | Main website layout |
| E-02 | Room catalogue | Room discovery and filters |
| E-03 | Registration/login | Guest authentication |
| E-04 | Booking form/quote | Booking validation |
| E-05 | Test payment checkout | Test Mode checkout screen |
| E-06 | Admin dashboard | Administrator functions |
| E-07 | DynamoDB table/index view | Database resource evidence |
| E-08 | S3 bucket configuration | Private object storage evidence |
| E-09 | Lex bot intents | Bot and intent configuration |
| E-10 | Lex test conversation | Intent and slot test |
| E-11 | Lambda test result | Fulfillment event and output |
| E-12 | CloudWatch log | Lambda diagnostic evidence |
| E-13 | Website chatbot widget | Integrated UI evidence |

Do not insert fabricated AWS console screenshots or use a Lex console test as proof that the deployed website widget is working.

## 9.6 Result Set Analysis

The result analysis should be based on actual executed tests. Record the date, environment, test data, expected result, observed result and evidence reference.

**Result summary worksheet:**

| Metric | Value to fill after testing |
|---|---:|
| Total test cases executed | [actual count] |
| Passed | [actual count] |
| Failed | [actual count] |
| Blocked / not executed | [actual count] |
| Positive cases passed | [actual count] |
| Negative cases passed | [actual count] |
| Chatbot intent tests passed | [actual count] |
| Chatbot integration tests passed | [actual count] |

Pass percentage = (Passed test cases ÷ Total executed test cases) × 100.

Do not report planned tests as passed tests.

## 9.7 Known Implementation and Release Status

- The main branch contains the hotel website, Express API, DynamoDB repository, booking/authentication/admin features and AWS storage integrations.
- The Elaryn chatbot is maintained on `feature/elaryn-2-chatbot`; its PR #31 is closed and unmerged.
- The feature-branch notes document a Lex V2 test alias and Lambda fulfillment integration.
- The feature-branch documentation identifies remaining work around hosted Express IAM identity, end-to-end website verification and merge/release checks.
- Some branch-only Lambda date follow-up changes require deployment to the AWS Lambda function before claiming that the live Lambda supports them.
- The final report must reflect the exact branch, commit, Lambda deployment and test evidence used for the college demonstration.

---

# CHAPTER 10 — FUTURE SCOPE

## 10.1 Conversational Room Booking

The chatbot can be extended from room discovery and guidance to a complete booking assistant. A future version may:
1. Collect dates, guests and room preference.
2. Call the authoritative Express booking quote/availability API.
3. Display a full server-calculated summary.
4. Ask the user for explicit confirmation.
5. Require authentication.
6. Create a pending booking using the same transactional booking service.
7. Direct the user to secure website checkout.
8. Confirm only after server-side payment verification.

The chatbot should not independently duplicate booking rules or write room-night reservations directly.

## 10.2 Dining Order Booking Through Chat

The dining section can be extended with menu search and food ordering. The chatbot may:
- Display menu categories and available items.
- Ask about item quantity and preferences.
- Build an order summary.
- Verify item availability and prices through the backend.
- Ask for explicit confirmation.
- Create the order through an authenticated, validated order API.
- Provide an order reference and status.

This feature requires new data models for menu inventory, orders, order items, order statuses and payment/refund rules. It is proposed future work and is not part of the current implementation.

## 10.3 Dietary and Nutrition-Aware Food Suggestions

A future assistant could recommend dishes based on voluntarily supplied dietary preferences and nutritional targets. Possible inputs:
- Vegetarian or non-vegetarian preference.
- Allergies and ingredient exclusions.
- Dietary preference (for example, vegan or low-sodium).
- User-provided calorie target or meal calorie limit.
- Portion size and nutritional information from a verified menu database.

The system should:
- Ask the user to provide preferences voluntarily.
- Avoid inferring medical conditions.
- Clearly display ingredient and allergen uncertainty.
- Use verified nutrition data where available.
- Avoid presenting recommendations as medical advice.
- Allow users to review ingredients and confirm orders themselves.
- Apply strong privacy controls and retention limits to sensitive preference data.

A chatbot must not claim that a dish is safe for a medical condition unless the relevant ingredient and cross-contamination information has been verified.

## 10.4 Additional AWS Services

Potential extensions:
- **Amazon SNS:** notification fan-out for confirmed order/booking events.
- **Amazon EventBridge:** event routing for booking and dining lifecycle events.
- **AWS Step Functions:** coordinating multi-step processes where durable workflow management is justified.
- **Amazon CloudWatch:** central metrics, alarms and log retention.
- **AWS Secrets Manager:** managing provider secrets and credentials.
- **Amazon Cognito:** a possible alternative identity provider if the authentication architecture is redesigned and migrated deliberately.

These are proposals, not claims of current implementation.

## 10.5 Multilingual Chatbot

The chatbot may be expanded to support additional locales and languages, subject to Lex locale availability, utterance design, translations and testing.

## 10.6 Voice-Based Concierge

A future interface may combine speech recognition and text-to-speech with the existing conversation logic for voice-based assistance.

## 10.7 Analytics and Personalisation

Aggregated, privacy-conscious analytics may help administrators understand common questions, room search trends and content gaps. Personalisation should use consent and minimum necessary data.

---

# CHAPTER 11 — CONCLUSION

Hotel Elara demonstrates how a web application can be extended with conversational cloud services. The hotel website provides the user interface and authoritative business workflows, while the backend provides validation, security and database access. Amazon Lex is used as the conversational layer for interpreting intents and collecting values. AWS Lambda provides a serverless fulfillment mechanism that can retrieve selected hotel information from DynamoDB.

A key design decision is to keep room and booking rules in the Express backend and to keep the chatbot's database permissions read-only. This prevents the conversational interface from bypassing the established booking, payment verification and ownership controls.

The project provides practical learning in web development, REST APIs, NoSQL data modelling, AWS IAM, serverless integration, chatbot design, testing and collaborative software engineering. Future development can extend the same foundation to dining orders, notifications and carefully controlled dietary recommendations.

The final evaluation should be supported by actual source code, deployed resource evidence, test results and screenshots from the exact release presented to the college.

---

# REFERENCES

Add the exact access date and edition/version used during final preparation. Suggested primary references:

1. Amazon Web Services, *Amazon Lex V2 Developer Guide*, https://docs.aws.amazon.com/lexv2/latest/dg/what-is.html
2. Amazon Web Services, *Amazon Lex V2 Runtime API Reference — RecognizeText*, https://docs.aws.amazon.com/lexv2/latest/APIReference/API_runtime_RecognizeText.html
3. Amazon Web Services, *AWS Lambda Developer Guide*, https://docs.aws.amazon.com/lambda/latest/dg/welcome.html
4. Amazon Web Services, *Using AWS Lambda with Amazon Lex V2*, https://docs.aws.amazon.com/lexv2/latest/dg/lambda.html
5. Amazon Web Services, *Amazon DynamoDB Developer Guide*, https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Introduction.html
6. Amazon Web Services, *DynamoDB Transactions*, https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html
7. Amazon Web Services, *Amazon S3 User Guide*, https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html
8. Amazon Web Services, *IAM User Guide*, https://docs.aws.amazon.com/IAM/latest/UserGuide/introduction.html
9. React Documentation, https://react.dev/learn
10. Node.js Documentation, https://nodejs.org/docs/latest/api/
11. Express Documentation, https://expressjs.com/
12. Razorpay Documentation, https://razorpay.com/docs/
13. Hotel Elara source repository, https://github.com/Swarajroy2006/AWS-hotel-elara

The team must add any books, articles, lecture notes, tutorials or other sources actually consulted. References should not be listed as read unless they were consulted.

---

# APPENDIX A — GLOSSARY

| Term | Meaning |
|---|---|
| API | Application Programming Interface |
| AWS | Amazon Web Services |
| ACID | Atomicity, Consistency, Isolation, Durability |
| CRUD | Create, Read, Update, Delete |
| ERD | Entity Relationship Diagram |
| GSI | Global Secondary Index |
| IAM | Identity and Access Management |
| KLOC | Thousand Lines of Code |
| Lambda | AWS serverless compute service |
| Lex | AWS conversational AI service |
| MVC | Model View Controller |
| NoSQL | Non-relational database model |
| OTP | One-Time Password |
| REST | Representational State Transfer |
| SRS | Software Requirements Specification |
| TTL | Time to Live |
| UI | User Interface |
| UX | User Experience |

# APPENDIX B — SAMPLE CHATBOT CONVERSATIONS

### Example 1: Room discovery

**Guest:** Hello.  
**Elaryn:** Welcome to Hotel Elara. I can help you explore rooms, check availability and find hotel information. What would you like to do?  
**Guest:** Show me rooms.  
**Elaryn:** Here are matching active rooms from the configured hotel inventory. The displayed rates are indicative.

[Insert actual chatbot screenshot]

### Example 2: Availability

**Guest:** Check room availability.  
**Elaryn:** What is your check-in date?  
**Guest:** [Future date]  
**Elaryn:** What is your check-out date?  
**Guest:** [Later date]  
**Elaryn:** How many guests will be staying?  
**Guest:** 2  
**Elaryn:** [Returns matching rooms if available.]

[Insert actual Lex/Lambda test screenshot]

### Example 3: Booking guidance

**Guest:** I want to reserve this room.  
**Elaryn:** I can guide you to the secure Hotel Elara booking flow. Please select the room, sign in, review the final quote and complete checkout on the website.

[Insert actual screenshot]

# APPENDIX C — AWS CONNECTION CHECKLIST

- [ ] AWS account and target regions verified.
- [ ] DynamoDB table and GSIs verified.
- [ ] S3 bucket privacy, encryption and versioning verified.
- [ ] Express runtime has least-privilege DynamoDB/S3 access.
- [ ] Lex bot locale and published test alias verified.
- [ ] Lex alias is associated with the intended Lambda function.
- [ ] Lambda runtime and handler verified.
- [ ] Lambda execution role has only required database read and log permissions.
- [ ] Express runtime has scoped Lex Runtime permission.
- [ ] Server-only environment variables configured.
- [ ] Direct Lex/Lambda tests executed.
- [ ] Website widget end-to-end tests executed.
- [ ] CloudWatch logs inspected without exposing secrets or guest data.
- [ ] Release branch and deployed Lambda package match the demonstrated version.

# APPENDIX D — ITEMS TO COMPLETE BEFORE SUBMISSION

- [ ] Insert college-approved title page.
- [ ] Add certificate, declaration and signatures.
- [ ] Add final team member names and roll numbers.
- [ ] Update table of contents and page numbers in the word processor.
- [ ] Insert actual website screenshots.
- [ ] Insert actual Lex intents/slots and console test evidence.
- [ ] Insert actual Lambda code/test and CloudWatch evidence.
- [ ] Insert DynamoDB/S3 resource evidence with account identifiers and secrets redacted.
- [ ] Measure actual LOC and calculate KLOC.
- [ ] Fill test execution counts and pass percentage from recorded results.
- [ ] Verify chatbot branch merge and deployed Lambda release status.
- [ ] Add actual references consulted and access dates.
- [ ] Have the mentor review factual claims before printing.


---

# PART II — CONSOLIDATED TECHNICAL DOCUMENTATION

> This section collects the repository's engineering documentation into this single file. The academic report above remains the main report; this section provides implementation-level details for development, deployment and viva preparation.

## Complete technology stack

| Layer / purpose | Technology or service | Role / status |
|---|---|---|
| Frontend | React 18, Vite, React Router, JavaScript/TypeScript where used, HTML5, CSS3 | Responsive guest and admin interface |
| API/backend | Node.js 20+, Express.js | REST API, middleware, business logic and security boundary |
| Validation | Zod | Request and input validation |
| Database | Amazon DynamoDB | Persistent single-table application store; `hotel-elara-main`, `ap-south-1` |
| Database access | AWS SDK for JavaScript v3 | Server-side DynamoDB operations and transactions |
| Object storage | Amazon S3 | Private room images and versioned website media; presigned access |
| Profile images | Cloudinary | Profile-photo upload and delivery integration |
| Email transport | Amazon Simple Email Service (Amazon SES) SMTP | OTP and transactional email delivery when selected |
| Email API | Brevo transactional email API | Alternative email provider selected with `EMAIL_PROVIDER=brevo-api` |
| Email SMTP alternative | Brevo SMTP | Alternative transport selected with `EMAIL_PROVIDER=brevo-smtp` |
| Mobile verification | SMS OTP API integration (IndiaHost adapter in repository) | Sends mobile OTP; production use must comply with Indian DLT registration, approved sender/header and content-template requirements |
| Conversational NLU | Amazon Lex V2 | Intents, utterances, slots and dialog management; Elaryn branch |
| Chatbot fulfillment | AWS Lambda, Python 3.12 | Read-only hotel-data fulfillment; Elaryn branch |
| Chatbot data | Amazon DynamoDB | Lambda queries hotel inventory and published facility data across configured region boundary |
| Payments | Razorpay Standard Checkout | Test Mode only; server-side verification |
| Email library | Nodemailer | SMTP-based delivery through SES or Brevo SMTP |
| Hosting configuration | Vercel | Client and Express API deployment configuration |
| Testing | Node.js built-in test runner, Vitest, Python `unittest` | Backend, frontend and Lambda tests |
| Code quality | ESLint, Prettier | Linting and formatting |
| CI | GitHub Actions | Install, test, build and lint workflow |
| Observability | Structured JSON logs, request IDs, health/readiness endpoints, admin operations metrics | Operational diagnostics; in-process metrics are instance-local |

### Email delivery: Amazon SES and Brevo API

The backend supports provider selection. Amazon SES SMTP is the default path; Brevo can be used either through SMTP or its transactional email API. These are alternative delivery transports, not two mandatory sequential relays.

- **Amazon SES SMTP:** configure `EMAIL_PROVIDER=ses`, `SMTP_HOST` (for example, the SES SMTP endpoint in the selected region), `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` and `SMTP_FROM_NAME`. Verify the sending domain/address, configure DKIM and MAIL FROM where applicable, and request SES production access before sending to recipients outside the sandbox.
- **Brevo API:** configure `EMAIL_PROVIDER=brevo-api`, `BREVO_API_KEY`, a verified sender identity, and shared sender settings. Keep the API key only on the backend; never expose it through `VITE_*` variables.
- **Brevo SMTP:** configure `EMAIL_PROVIDER=brevo-smtp`, `BREVO_SMTP_HOST`, `BREVO_SMTP_PORT`, `BREVO_SMTP_SECURE`, `BREVO_SMTP_USER` and `BREVO_SMTP_KEY`.
- Email delivery may be used for email OTP and supported transactional notifications. A provider accepting an API/SMTP request does not by itself prove inbox delivery.

### Mobile OTP through an SMS API and DLT provider

Mobile OTP is delivered through a server-side SMS gateway API. The repository currently contains an IndiaHost adapter and configuration variables (`INDIAHOST_OTP_API_URL`, `INDIAHOST_OTP_USERNAME`, `INDIAHOST_OTP_KEY`, `INDIAHOST_OTP_TIMEOUT_SECONDS`). Describe this as an SMS API integration; do not claim the gateway is itself a DLT operator unless the provider's registration and routing documentation confirms that.

For production SMS delivery in India, the SMS route must satisfy applicable TRAI/DLT requirements. The organisation/entity should complete required Principal Entity registration, header/sender registration and content-template registration with its DLT ecosystem/provider; the SMS service provider routes messages using the approved header and template identifiers. Confirm whether the gateway API requires an entity ID, sender/header, template ID, consent/PE registration details or other provider-specific fields. Add only the actual configured fields to deployment documentation. OTP text should be an approved transactional template and must not be altered in ways that break template matching. Do not put OTPs, API keys or full phone numbers in logs.

Email OTP and mobile OTP are separate delivery channels. Email registration verification is required by the documented application flow. Mobile verification is conditional on `AUTH_REQUIRE_MOBILE_VERIFICATION=true`; the SMS provider must be configured and live delivery separately verified before claiming production operation.

### Provider configuration summary

| Provider | Key configuration | Security rule |
|---|---|---|
| SES SMTP | `EMAIL_PROVIDER=ses`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, sender | Credentials are backend-only; use SES SMTP credentials, not general AWS access keys |
| Brevo API | `EMAIL_PROVIDER=brevo-api`, `BREVO_API_KEY` | Store API key as server secret |
| Brevo SMTP | `EMAIL_PROVIDER=brevo-smtp`, `BREVO_SMTP_*` | Store SMTP key as server secret |
| SMS API adapter | `INDIAHOST_OTP_API_URL`, `INDIAHOST_OTP_USERNAME`, `INDIAHOST_OTP_KEY` | Keep credentials server-side; use DLT-approved header/template route |

## Table of contents and formatting guide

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




---

# REFERENCE — Project overview and repository guide

# Hotel Elara — Project Overview

## Project summary

**Hotel Elara — Stay Beyond Expectations** is a hotel discovery, reservation and management web application. It provides public room discovery and booking, guest accounts, administrative hotel operations, and integrations for persistence, media, notifications and payment testing.

## Objectives

1. Present hotel information and room inventory through a responsive website.
2. Let guests register, sign in, view rooms, check date availability, create and manage reservations.
3. Give administrators controlled tools to manage rooms, bookings, guests, content and operational reporting.
4. Persist production application data in Amazon DynamoDB.
5. Store room and website media in private Amazon S3.
6. Keep business rules in the Express backend so website and future conversational interfaces share the same source of truth.
7. Provide an AWS Lex V2 virtual concierge as a separately tracked feature branch.

## User roles

### Guest
- Browse published hotel information and active room inventory.
- Filter rooms and request date-specific availability.
- Register and verify a contact channel.
- Sign in using password or OTP-based flow.
- Create a reservation and complete configured Test Mode checkout.
- View booking history, modify eligible bookings, cancel according to policy, and manage profile features.

### Administrator
- Sign in through the admin login flow.
- Manage room inventory, room status, images and booking operations.
- View guest information and booking records according to role permissions.
- Manage editorial content and public hotel information.
- Review audit logs, operational health, metrics and failed-payment information.

## Feature areas

| Area | Description |
|---|---|
| Public website | Home, rooms, room detail, about, dining, contact and shared layouts |
| Room catalog | Active room listing, detail, filters, rate and capacity display |
| Availability | Date-range availability using room-night reservation records |
| Booking | Server-side quote, temporary hold, payment verification, cancellation and completion |
| Guest account | Registration, contact verification, password/OTP login, profile, booking history |
| Admin portal | Dashboard, rooms, bookings, guests, reports, availability, content and operations |
| Editorial CMS | Dining, gallery, testimonials, facilities/settings content with publish lifecycle |
| Media | Private S3 room images and public website assets; Cloudinary profile photos |
| Notifications | Email through SES/Brevo and optional mobile OTP through IndiaHost |
| Payments | Razorpay Standard Checkout Test Mode only |
| Observability | Health/readiness, structured logs, request IDs, metrics, grouped errors and alerts |
| Virtual concierge | Elaryn 2.0 Lex/Lambda implementation on a separate unmerged feature branch |

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router, Axios |
| Backend | Node.js, Express |
| Validation | Zod |
| Database | Amazon DynamoDB (single-table design) |
| AWS SDK | JavaScript SDK v3 |
| Media | Amazon S3, Cloudinary for profile photos |
| Email | Nodemailer with Amazon SES SMTP or Brevo |
| SMS | IndiaHost OTP API adapter |
| Payment | Razorpay Standard Checkout in Test Mode |
| Chatbot branch | Amazon Lex V2 + Python 3.12 AWS Lambda |
| Tests | Node test runner, Vitest, Python unittest |
| Lint/build | ESLint, Vite, Prettier |
| Hosting configuration | Vercel |

## Project status and boundaries

The current `main` branch contains the core website, Express API, DynamoDB repository, room and booking logic, authentication, admin operations, media adapters, provider integrations, documentation and tests.

Important limitations:
- The in-memory data store is volatile and must not be used in production.
- Cloud resources and provider credentials are provisioned outside application code; checked-in configuration does not prove live access.
- Razorpay is Test Mode only; no live payment flow is implemented.
- The contact form validates and accepts submissions but does not deliver messages, according to the repository README.
- Elaryn 2.0 is on a separate feature branch and is not part of the current main-branch release.
- The chatbot is read-only for room and facility data; it does not create/cancel bookings or expose guest booking records.
- Production readiness requires validating deployed identity, AWS access, provider configuration and end-to-end flows.

## Brand and design direction

- Name: **Hotel Elara**
- Tagline: **Stay Beyond Expectations**
- Visual direction: premium boutique hospitality, editorial layout, generous spacing and immersive photography.
- Palette: ivory, warm cream, deep forest green, charcoal and muted gold.
- Typography direction: elegant serif headings with a clean sans-serif body.

## Repository map

```text
client/       React/Vite web application
server/       Express API, domain services, repositories, Lambda source/tests
docs/         Architecture, API, AWS, database, chatbot and operations documentation
.github/      Continuous-integration workflows
```

## Development workflow

1. Install dependencies at the root with `npm install`.
2. Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env`.
3. Configure local data mode and a secure random `AUTH_HMAC_SECRET`.
4. Run both services with `npm run dev`.
5. Run tests with `npm test`, build with `npm run build`, lint with `npm run lint`.

See [README](../README.md), [system architecture](./architecture/overview.md), [DynamoDB schema](./database/schema.md), [API contract](./api/endpoints.md) and [AWS setup](./aws/setup.md).


---

# REFERENCE — System architecture

# Hotel Elara — System Architecture

## Overview

Hotel Elara is a React/Vite hotel web application backed by a Node.js/Express REST API. The API is the security and business-logic boundary. It owns validation, authentication, room and booking workflows, payment verification, media operations, and access to persistence.

## Runtime architecture

```mermaid
flowchart TB
  Guest[Guest Browser] --> React[React + Vite]
  Admin[Admin Browser] --> React
  React -->|HTTPS / JSON / cookies| API[Express API]
  API --> Auth[Auth / OTP / Session Services]
  API --> Domain[Room / Booking / Admin / Content Services]
  Domain --> Repo[Repository Interface]
  Repo --> DDB[(Amazon DynamoDB)]
  API --> S3[(Private Amazon S3)]
  API --> Mail[Email Provider: SES or Brevo]
  API --> SMS[IndiaHost SMS OTP]
  API --> CR[Cloudinary Profile Photos]
  API --> Pay[Razorpay Test Mode]
  API --> Obs[Structured Logs / Metrics]
```

The browser never receives AWS credentials and never calls DynamoDB directly.

## Application layers

| Layer | Location | Responsibility |
|---|---|---|
| Browser application | `client/src` | Public website, guest account and admin portal |
| API composition | `server/src/app.js` | Middleware, route registration, health endpoints, centralized errors |
| HTTP routes | `server/src/routes` | HTTP mapping, route-level controls and service calls |
| Validation | `server/src/validators` | Zod request schemas |
| Domain services | `server/src/services` | Booking, room, payment, auth, content and notification workflows |
| Persistence | `server/src/repositories` | DynamoDB and development-only in-memory implementations |
| AWS config | `server/src/config` | Environment, DynamoDB and S3 clients |
| Observability | `server/src/observability` | Request context, metrics, errors, readiness and alert hooks |

## Data persistence

Production uses one DynamoDB table, `hotel-elara-main`, in `ap-south-1`. It uses a composite `PK` / `SK` key and GSIs `GSI1`, `GSI2` and `GSI3`. See [DynamoDB schema](../database/schema.md) for item key formats and access patterns.

Development can use `DATA_STORE=memory`; this is volatile, test/development-only, and rejected in production. The repository interface lets services use the same domain contracts with either persistence adapter.

## Booking consistency

A room-night reservation is represented by a record keyed under `ROOM#<roomId>` and `NIGHT#YYYY-MM-DD`. Booking creation writes the pending booking and all required room-night holds in a DynamoDB transaction with conditional writes. This prevents two concurrent requests from successfully holding the same room-night. A pending hold becomes active only after server-side verification of captured Test Mode payment. Expired holds are released synchronously by application requests; DynamoDB TTL is not used to decide availability.

Dates use ISO calendar values (`YYYY-MM-DD`) and checkout is exclusive.

## Authentication and trust boundaries

- The server owns account roles and loads them from DynamoDB on authenticated requests.
- Passwords use Argon2id; OTP values are stored as HMACs; opaque session and CSRF tokens are stored as SHA-256 hashes.
- The session cookie is HTTP-only and SameSite Strict; it is Secure in production.
- State-changing API requests require an allowed Origin and, for authenticated operations, a CSRF token.
- Admin APIs require a server-validated ADMIN role.
- Public browser code never receives AWS IAM credentials or payment secrets.

## External providers

- Email: Amazon SES SMTP by default, with Brevo SMTP/API adapters.
- SMS: IndiaHost adapter, when configured.
- Media: private S3 for room/public website assets; Cloudinary for authenticated profile photos.
- Payment: Razorpay Standard Checkout Test Mode only. Live payments are not supported by the current configuration.

## Hosting

The repository includes Vercel configuration for the Vite client and Express API under one project, routing `/api/*` to the server and other paths to the client. AWS data services remain in their configured regions independently of the hosting provider.

## Chatbot — separate feature branch

Elaryn 2.0 exists on `feature/elaryn-2-chatbot`, not the current `main` branch. Its proposed flow is:

```mermaid
flowchart TB
  Widget[React Elaryn Widget] -->|POST /api/chatbot/messages| Express[Express Gateway]
  Express -->|SigV4 RecognizeText| Lex[Amazon Lex V2 - us-east-1]
  Lex -->|Fulfillment code hook| Lambda[AWS Lambda - Python 3.12]
  Lambda -->|Read-only Query| DDB[(Hotel Elara DynamoDB - ap-south-1)]
  Lambda --> Lex
  Lex --> Express
  Express --> Widget
```

The Lambda handler is read-only for hotel data. It may return room discovery, indicative rates, date-based availability, hotel information and published facilities. Booking creation, cancellation, account data and final pricing remain in the authenticated Express booking workflows.

Release boundary: the chatbot branch/PR is not merged into `main`. The branch documentation reports that local Lex calling is configured, while the deployed Express hosting identity still needs verification and scoped `lex:RecognizeText` access. Branch code and deployed Lambda code must not be assumed identical; deploy and verify Lambda separately before treating branch-only follow-up parsing as live.


---

# REFERENCE — Data flow and booking lifecycle

# Data Flow and Booking Lifecycle

## Room discovery

1. Guest browser requests `GET /api/rooms` with optional category, guest, price, bed, amenity and sorting filters.
2. Express validates query parameters.
3. Room service reads active room items through the repository.
4. Repository queries DynamoDB `GSI1` using the room-catalog partition.
5. If a date window was supplied, the service checks room-night reservation items.
6. The API returns room details and safe image URLs. Browser does not receive storage credentials.

## Availability model

Each occupied night has a reservation item:
- Partition key: `PK=ROOM#<roomId>`
- Sort key: `SK=NIGHT#YYYY-MM-DD`
- Status: `HELD`, `ACTIVE`, or `RELEASED`

Check-in night is included; checkout date is excluded. Active reservation items block availability. An unexpired held night also blocks availability. Expired held records are released synchronously by the application before availability decisions.

## Booking creation and payment

1. Guest submits a room/date/guest selection.
2. Express validates input and computes price from stored INR room rates and configured pricing rules.
3. Backend creates a Razorpay Test Mode order.
4. A DynamoDB transaction writes the `PENDING_PAYMENT` booking and conditional room-night holds.
5. Client completes Razorpay Standard Checkout in Test Mode.
6. Client callback is not trusted as proof of payment.
7. Server verifies signature and fetches payment state from Razorpay, then checks order ID, stored amount, currency and booking.
8. A DynamoDB transaction changes booking to `CONFIRMED` and room-night items from `HELD` to `ACTIVE`.
9. Failed/expired/cancelled pending bookings release room nights.

## Guest account

Registration creates a GUEST account and contact uniqueness locks. The selected primary contact is verified using OTP before account activation. Session values are random opaque tokens; only their hash is stored. Each authenticated request reloads account role and state from DynamoDB.

## Admin operations

Admin API calls require an active session and server-side ADMIN role. Room updates use optimistic concurrency. Booking cancellation/completion are constrained by allowed state transitions and recorded through audit mechanisms where implemented.

## Editorial content

Admin creates content in DRAFT. Publish validates required fields and assets, then marks PUBLISHED. Public endpoints return published content only. Unpublish and archive remove content from public queries; restore returns archived content to DRAFT.

## Elaryn chatbot branch

1. Widget posts text and a random session identifier to Express.
2. Express validates request, checks origin and rate limit, attaches whether the requester has a guest session, and signs a Lex V2 Runtime request.
3. Lex manages intent recognition and slots.
4. Lambda queries active rooms, room-night reservations and published facilities.
5. Lambda returns a conversational payload through Lex session attributes.
6. Express correlates the response to the current turn and returns supported fields to React.
7. Booking/account/payment actions remain on secure website APIs.


---

# REFERENCE — API guide

# API Guide

## Base URL and conventions

All endpoints are mounted under `/api`. The machine-readable contract is [OpenAPI 3.1](./openapi.json), and the full route inventory is in [endpoints.md](./endpoints.md).

Success envelope:
```json
{ "success": true }
```

Error envelope:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "One or more fields are invalid."
  }
}
```

Validation uses Zod. Internal stack traces are not returned to clients. Typical status codes: 400 invalid input, 401 unauthenticated, 403 unauthorized/CSRF/origin, 404 missing resource, 409 booking conflict, 413 upload too large, 429 rate-limited, 500 unexpected failure, and 503 required provider unavailable.

## Route modules

| Route module | Base route | Description |
|---|---|---|
| `auth-routes.js` | `/auth` | Registration, OTP, login, sessions, profile, recovery, bootstrap admin |
| `room-routes.js` | `/rooms` | Room listing/detail, date availability and quote |
| `booking-routes.js` | `/bookings` | Guest booking lifecycle and history |
| `admin-routes.js` | `/admin` | Admin dashboard, inventory, bookings, guest/report/operations features |
| `admin-content-routes.js` | `/admin/content` | Admin editorial CMS workflow |
| `content-routes.js` | `/content` | Public published content |
| `asset-routes.js` | `/assets` | Allowlisted public asset delivery |
| `contact-routes.js` | `/contact` | Contact request validation |
| `razorpay-webhook-routes.js` | `/webhooks/razorpay` | Test Mode webhook reconciliation |
| `chatbot-routes.js` | `/chatbot` | Elaryn 2.0 endpoint, on separate feature branch only |

## Common endpoint groups

Consult [endpoints.md](./endpoints.md) for exact access rules and request/response details.

### Health
- `GET /health`: lightweight API process status.
- `GET /health/live`: liveness.
- `GET /health/ready`: dependency readiness including DynamoDB.

### Authentication
- `POST /auth/register`
- `POST /auth/verify-registration`
- `POST /auth/login`
- `POST /auth/admin-login`
- `POST /auth/login/send-otp`
- `POST /auth/login/verify-otp`
- `POST /auth/logout`
- `GET /auth/me`

### Rooms and bookings
- `GET /rooms`
- `GET /rooms/:roomId`
- `GET /rooms/:roomId/availability`
- `POST /rooms/quote`
- Booking create, list, detail, modify, cancel and checkout routes are documented in the endpoint inventory.

### Administration
Admin dashboard, rooms, bookings, guest management, content CMS, reports, audit logs and operations routes require a server-validated ADMIN role. State-changing operations also require CSRF and trusted Origin checks.

## Authentication and CSRF

Authentication uses opaque server-backed `elara_session` cookies. They are HTTP-only, SameSite Strict, scoped to `/api`, and Secure in production. The `elara_csrf` cookie is browser-readable; authenticated state-changing requests send its value in `X-CSRF-Token`. Unsafe requests require an allowed Origin. The backend loads role from the account record; do not trust client-provided role flags.

## Date and booking rules

- Dates are ISO `YYYY-MM-DD` values.
- Check-in must be a future date; checkout must be later and is exclusive.
- Room price and all fees are calculated by the server.
- A room-night can be held by only one successful reservation transaction.
- Pending reservations are not confirmed until server-side payment verification succeeds.
- Razorpay integration is Test Mode only.

## API documentation maintenance

Update the OpenAPI document when adding or changing production routes. Keep `endpoints.md` synchronized with middleware access, validation, request schemas, status codes and side effects. Test documented routes with automated contract/API tests.


---

# REFERENCE — Complete API endpoint inventory

# API endpoints

Base path: `/api`. Successful responses use `{ "success": true, ... }`; errors use `{ "success": false, "error": { "code", "message", "fields?" } }`. Validation errors are HTTP 400, unauthenticated calls are 401, missing admin role is 403, unavailable/conflicting reservations are 409, absent resources are 404, and unconfigured cloud services are 503. Internal exceptions and stack traces are not returned.

The machine-readable OpenAPI 3.1 contract is [openapi.json](openapi.json). Validate it with `npx --yes @redocly/cli lint docs/api/openapi.json`. The contract covers production routes; the conditional OTP delivery test routes below remain environment-gated.

Authentication uses an opaque `elara_session` cookie backed by DynamoDB. It is `HttpOnly`, `SameSite=Strict`, scoped to `/api`, and `Secure` in production. The separate `elara_csrf` cookie is readable by the browser and scoped to `/`; for authenticated state-changing requests, send its value in `X-CSRF-Token`. All state-changing requests require an allowed `Origin`, including public login, registration, and logout requests. Roles are loaded from the server-side account record, never trusted from the browser.

## Shared contract

Example booking request:

```json
{
  "roomId": "garden-suite",
  "checkIn": "2027-06-10",
  "checkOut": "2027-06-13",
  "guests": 2
}
```

Example booking response (`201 Created`):

```json
{
  "success": true,
  "booking": {
    "bookingId": "booking-123",
    "roomId": "garden-suite",
    "checkIn": "2027-06-10",
    "checkOut": "2027-06-13",
    "nights": ["2027-06-10", "2027-06-11", "2027-06-12"],
    "guestCount": 2,
    "pricePerNight": 240,
    "totalPrice": 720,
    "currency": "INR",
    "paymentAmount": 72000,
    "paymentStatus": "CREATED",
    "status": "PENDING_PAYMENT"
  },
  "checkout": {
    "keyId": "rzp_test_public_key_id",
    "orderId": "order_test_123",
    "amount": 72000,
    "currency": "INR"
  }
}
```

Every error response has this shape; `fields` is present for Zod validation failures and contains dotted field paths:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "One or more fields are invalid.",
    "fields": [
      { "path": "checkIn", "message": "Check-in must be a future date." }
    ]
  }
}
```

| HTTP status | Meaning                                                                              | Example codes                                                          |
| ----------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `400`       | Invalid body, query, date, or state value                                            | `VALIDATION_FAILED`, `INVALID_DATES`, `CHECK_IN_NOT_FUTURE`            |
| `401`       | Missing, invalid, expired, or revoked session                                        | `AUTH_REQUIRED`, `INVALID_SESSION`                                     |
| `403`       | Admin role, CSRF token, or Origin check failed                                       | `ADMIN_REQUIRED`, `CSRF_INVALID`, `CSRF_ORIGIN_DENIED`                 |
| `404`       | Route or resource absent; another guest's booking is intentionally indistinguishable | `ROUTE_NOT_FOUND`, `ROOM_NOT_FOUND`, `BOOKING_NOT_FOUND`               |
| `409`       | Reservation conflict or invalid state transition                                     | `ROOM_UNAVAILABLE`, `INVALID_BOOKING_TRANSITION`, `STAY_NOT_COMPLETED` |
| `413`       | Upload exceeds configured size limit                                                 | `PHOTO_TOO_LARGE`, `IMAGE_TOO_LARGE`                                   |
| `429`       | Rate limit exceeded                                                                  | `RATE_LIMITED`                                                         |
| `500`       | Unexpected server failure; details are logged server-side only                       | `INTERNAL_ERROR`                                                       |
| `503`       | Required cloud/provider service is unavailable                                       | Provider-specific `*_UNAVAILABLE` or delivery code                     |

Validation constraints are enforced server-side:

- JSON request bodies are limited to 1 MiB. Schemas marked strict reject unknown fields.
- Email values are trimmed, validated, limited to 254 characters, and normalized to lowercase. Names are trimmed and limited to 1-80 characters.
- Passwords are at most 128 characters and must contain at least three of lowercase, uppercase, number, or symbol.
- OTP values are exactly six digits. OTP expiry, resend cooldowns, and attempt limits are server controlled.
- Dates are real UTC calendar dates in `YYYY-MM-DD`; check-in must be after today, check-out must follow check-in, and a stay may not exceed 98 nights.
- Booking `guests` is an integer from 1 to 12 and must also fit the selected room's capacity. Booking prices are always server-calculated.
- Room fields have the limits in the OpenAPI schemas; notable limits include occupancy 1-12, up to 30 amenities and 40 features, and a positive nightly price no greater than 100,000.
- Profile photos accept JPEG, PNG, WebP, or AVIF up to 5 MiB. Room-image uploads accept those formats and use the configured S3 upload size limit.

## Booking states

```mermaid
stateDiagram-v2
		[*] --> PENDING_PAYMENT: Test Mode order created and room-nights held
		PENDING_PAYMENT --> CONFIRMED: server verifies captured payment before hold expiry
		PENDING_PAYMENT --> EXPIRED: hold expires
		PENDING_PAYMENT --> CANCELLED: guest/admin cancels
		CONFIRMED --> CANCELLED: guest/admin before check-in
		CONFIRMED --> COMPLETED: admin on/after check-out
		CANCELLED --> [*]
		EXPIRED --> [*]
		COMPLETED --> [*]
```

Payment state is stored separately as `CREATED`, `FAILED`, `CAPTURED`, or `EXPIRED`. Cancelled and completed bookings are terminal; repeating a cancellation returns the existing cancelled booking. Only a server-verified captured Test Mode payment can confirm a booking.

## Pagination and filtering

There is no public page/cursor pagination today. `GET /rooms` returns all matching active rooms. Filters combine with AND semantics; repeated `amenities` values require every amenity to match. `checkIn` and `checkOut` must be supplied together, and matching occupied room-nights are excluded. Supported sort values are `featured`, `price-asc`, `price-desc`, and `size-desc`.

`GET /bookings` returns the signed-in guest's bookings newest first, capped at 100; it accepts no filter or pagination parameters. `GET /admin/bookings` supports server-side cursor pagination (`limit` up to 100, opaque `cursor`), sorting (`createdAt`, `checkIn`, `checkOut`, `guestName`, `roomName`, `totalPrice`, `status`), and filtering (`status`, `paymentStatus`, `roomId`, `userId`, `checkInFrom`/`checkInTo` or `from`/`to`, `checkOutFrom`/`checkOutTo`, `createdFrom`/`createdTo`, and `search`). Invalid filters or cursors return `400`.

## Health and authentication

| Method / URL                                                              | Access                           | Request                                                                            | Result                                                                                                                                                                                      |
| ------------------------------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                                                             | Public                           | —                                                                                  | API liveness and configured data-store mode; does not assert cloud connectivity                                                                                                             |
| `POST /auth/register`                                                     | Public, rate-limited             | `{ firstName, lastName, email, phoneNumber, password }`                            | Creates a GUEST account and sends an email OTP; sends an SMS OTP only when `AUTH_REQUIRE_MOBILE_VERIFICATION=true`                                                                          |
| `POST /auth/register`                                                     | Public, rate-limited             | `{ firstName, lastName, email?, phoneNumber?, primaryChannel?, password }`         | Requires at least one contact; the primary contact is verified before activation. If both contacts are provided, `primaryChannel` selects `email` or `sms` (defaults to email when present) |
| `POST /auth/verify-registration`                                          | Public, rate-limited             | `{ channel: "email" \| "sms", contact, code }`                                     | Verifies the selected registration contact and activates eligible accounts                                                                                                                  |
| `POST /auth/resend-registration-otp`                                      | Public, rate-limited             | `{ channel: "email" \| "sms", contact }`                                           | Resends a registration code with generic public messaging                                                                                                                                   |
| `POST /auth/verify-email` (`/auth/confirm` alias)                         | Public, rate-limited             | `{ email, code }`                                                                  | Verifies and consumes the email OTP                                                                                                                                                         |
| `POST /auth/verify-phone` (`/auth/verify-mobile` alias)                   | Public, rate-limited             | `{ email, code }`                                                                  | Verifies and consumes the mobile OTP                                                                                                                                                        |
| `POST /auth/resend-email-otp`                                             | Public, rate-limited             | `{ email }`                                                                        | Resends an email verification challenge with a generic response                                                                                                                             |
| `POST /auth/resend-mobile-otp`                                            | Public, rate-limited             | `{ email }`                                                                        | Resends a mobile verification challenge with a generic response                                                                                                                             |
| `POST /auth/login`                                                        | Public, rate-limited             | `{ identifier, password }` or legacy `{ email, password }`                         | Accepts a registered email or mobile number, verifies Argon2id password and account status, then sets HTTP-only session and CSRF cookies                                                    |
| `POST /auth/admin-login`                                                  | Public, rate-limited             | `{ email, password }`                                                              | Same foundation; only a DynamoDB account with role `ADMIN` can sign in                                                                                                                      |
| `POST /auth/login/send-otp`                                               | Public, rate-limited             | `{ channel: "email" \| "sms", contact }`                                           | Sends a short-lived sign-in code only to an active account's verified contact; response does not reveal account existence                                                                   |
| `POST /auth/login/verify-otp`                                             | Public, rate-limited             | `{ channel: "email" \| "sms", contact, code }`                                     | Consumes the single-use login OTP and sets the standard session and CSRF cookies                                                                                                            |
| `POST /auth/refresh`                                                      | Authenticated session + CSRF     | —                                                                                  | Rotates the opaque session and revokes the prior session                                                                                                                                    |
| `POST /auth/logout`                                                       | Public, allowed Origin           | —                                                                                  | Revokes the presented session and clears cookies                                                                                                                                            |
| `POST /auth/forgot-password`                                              | Public, rate-limited             | Legacy `{ email }` or `{ channel: "email" \| "sms", contact }`                     | Starts recovery without disclosing whether the account exists; SMS recovery requires a verified number                                                                                      |
| `POST /auth/reset-password`                                               | Public, rate-limited             | Legacy `{ email, code, newPassword }` or `{ channel, contact, code, newPassword }` | Consumes the purpose-bound recovery OTP, changes the password, and invalidates prior sessions                                                                                               |
| `POST /auth/change-password`                                              | Guest + CSRF                     | `{ currentPassword, newPassword }`                                                 | Changes password and invalidates prior sessions                                                                                                                                             |
| `POST /auth/bootstrap-admin`                                              | Public, one-time bootstrap token | `{ email, token }`                                                                 | Promotes one verified active account to the initial ADMIN                                                                                                                                   |
| `GET /auth/me`                                                            | Optional session                 | —                                                                                  | `{ authenticated, profile, isAdmin }`                                                                                                                                                       |
| `PATCH /auth/me`                                                          | Guest + CSRF                     | `{ firstName?, lastName? }`                                                        | Updates profile fields only; role and contacts cannot be changed here                                                                                                                       |
| `POST /auth/me/profile-photo`                                             | Guest/admin + CSRF, rate-limited | Multipart field `photo`                                                            | Validates a JPEG/PNG/WebP/AVIF up to 5 MB, stores it as an authenticated Cloudinary asset, and replaces the prior photo safely                                                              |
| `DELETE /auth/me/profile-photo`                                           | Guest/admin + CSRF, rate-limited | —                                                                                  | Removes the current user's photo reference and corresponding authenticated Cloudinary asset                                                                                                 |
| `POST /auth/me/change-email` / `POST /auth/me/change-phone`               | Guest + CSRF                     | New `email` or `phoneNumber`, plus `currentPassword`                               | Reauthenticates with the current password and sends a verification challenge to the new contact; also supports adding a missing contact                                                     |
| `POST /auth/me/verify-email-change` / `POST /auth/me/verify-phone-change` | Guest + CSRF                     | `{ code }`                                                                         | Verifies the new contact and atomically swaps its unique-contact lock                                                                                                                       |

## SMS delivery test

Both OTP test pages are enabled by default; set `INDIAHOST_OTP_TEST_PAGE_ENABLED=false` to disable them. `DATA_STORE=dynamodb` is required. In development, requests must originate from loopback. In production, the pages and endpoints require an authenticated administrator session. For SMS, use only numbers you control or have permission to test.

| Method / URL            | Access                                            | Request                              | Result                                                                                                                         |
| ----------------------- | ------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `POST /test-otp/send`   | Development loopback, or production administrator | `{ phoneNumber }` (10 Indian digits) | Sends a six-digit SMS OTP; resends after one minute, reusing the code for the first three minutes before issuing a replacement |
| `POST /test-otp/verify` | Development loopback, or production administrator | `{ phoneNumber, code }`              | Verifies and consumes the OTP; maximum five attempts                                                                           |

## Email delivery test

`INDIAHOST_OTP_TEST_PAGE_ENABLED` also controls the email test page. `DATA_STORE=dynamodb` is required. In development, requests must originate from loopback. In production, the page and endpoints require an authenticated administrator session. Use only email addresses you control or have permission to test. Provider acceptance does not guarantee inbox placement; check the inbox and spam folder.

| Method / URL                  | Access                                            | Request           | Result                                                                                                                           |
| ----------------------------- | ------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `POST /test-email-otp/send`   | Development loopback, or production administrator | `{ email }`       | Sends a six-digit email OTP; resends after one minute, reusing the code for the first three minutes before issuing a replacement |
| `POST /test-email-otp/verify` | Development loopback, or production administrator | `{ email, code }` | Verifies and consumes the OTP; maximum five attempts                                                                             |

## Public rooms

| Method / URL                                      | Access              | Request                                                                                                               | Result                                                                                       |
| ------------------------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `GET /rooms`                                      | Public              | Optional `category`, `guests`, `maxPrice`, `bedType`, repeated `amenities`, `sortBy`, and paired `checkIn`/`checkOut` | Active rooms; if dates are present, rooms with an occupied room-night are excluded           |
| `GET /rooms/:roomId`                              | Public              | Path room ID                                                                                                          | Active room and accessible image URLs                                                        |
| `POST /rooms/quote`                               | Public              | `{ checkIn, checkOut, roomId \| rooms[], adults?, children?, guests?, promoCode? }`                                   | Server-calculated pricing breakdown (subtotal, promo discount, GST, service fee, total), cancellation policy, and availability |
| `GET /assets/public/:category/:version/:filename` | Public content only | Safe category, version, and filename path segments                                                                    | Redirects to a fresh short-lived S3 GET URL for an object under the configured public prefix |

Dates must be valid UTC `YYYY-MM-DD`; check-in must be in the future, checkout later than check-in, and stay length is at most 98 nights.

## Public editorial content

Public editorial endpoints return only `PUBLISHED` items, strip admin/audit metadata, emit `Cache-Control: public, max-age=60, stale-while-revalidate=300`, `ETag`, and `Last-Modified`, and respond with `304 Not Modified` when `If-None-Match` matches.

| Method / URL | Access | Result |
|---|---|---|
| `GET /content/dining` | Public | Published dining overview with published menu items and categories |
| `GET /content/dining/:slug` | Public | Specific published dining venue and its published menu items |
| `GET /content/gallery` | Public | Published gallery items sorted by `sortOrder` |
| `GET /content/testimonials` | Public | Published guest testimonials sorted by `sortOrder` |
| `GET /content/settings/public` | Public | Published site/editorial settings (tagline, hero subcopy, contact, address, hours, socials, hero/about copy & imagery) |

## Guest bookings

All booking endpoints require a guest session. Booking requests accept either legacy `{ roomId, checkIn, checkOut, guests }` or multi-room `{ checkIn, checkOut, rooms: [{ roomId, adults?, children?, guests? }], adults?, children?, promoCode? }`. Client-supplied prices, taxes, discounts, and totals are ignored/rejected.

| Method / URL | Access | Result |
|---|---|---|
| `POST /bookings/quote` | Guest | Server-side quote preview for single or multi-room stays with promo, GST, service fee, and cancellation policy |
| `POST /bookings` | Guest + CSRF | Requires stored room prices in INR, calculates subtotal/promo/GST/service fee server-side, snapshots cancellation policy, and atomically creates a `PENDING_PAYMENT` booking with temporary room-night holds |
| `GET /bookings` | Guest | Authenticated guest's booking history only (normalized for legacy & multi-room records) |
| `GET /bookings/:bookingId` | Owning guest | Booking detail including pricing, timeline, invoice ID, and email statuses; other guests receive 404 |
| `PATCH /bookings/:bookingId` | Owning guest + CSRF | Atomically modifies dates, rooms, guests, or promo code on `PENDING_PAYMENT` or future `CONFIRMED` bookings |
| `POST /bookings/:bookingId/simulate-payment` | Owning guest + CSRF | Accepts `{ "outcome": "success" \| "failure" }`. Success atomically confirms the booking, activates held nights, generates `invoiceId`, and triggers confirmation email |
| `POST /bookings/:bookingId/verify-payment` | Owning guest + CSRF | Requires `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature`; verifies the HMAC, fetches payment state from Razorpay, checks order/amount/currency/captured status, then atomically confirms the booking and activates held nights |
| `POST /bookings/:bookingId/retry-payment` | Owning guest + CSRF | Starts a new demo attempt or Razorpay Test Mode order after a failed attempt while the original room hold remains active |
| `GET /bookings/:bookingId/invoice` | Owning guest | Returns structured itemized invoice with simulated-payment disclaimer |
| `POST /bookings/:bookingId/resend-confirmation` | Owning guest + CSRF | Resends booking confirmation email and appends to timeline |
| `POST /bookings/:bookingId/send-reminder` | Owning guest + CSRF | Sends pre-arrival stay reminder email for confirmed bookings |
| `POST /bookings/:bookingId/cancel` | Owning guest + CSRF | Evaluates cancellation policy (48h free window vs 1-night fee), releases room-night reservations atomically, and sends cancellation email |

`POST /webhooks/razorpay` is mounted at the API root as `/api/webhooks/razorpay`. It accepts a raw JSON body, requires `X-Razorpay-Signature` and `x-razorpay-event-id`, verifies the signature with `RAZORPAY_WEBHOOK_SECRET`, fetches payment state from Razorpay, and deduplicates events. Configure `payment.captured` and `payment.failed` in the Razorpay Test Mode dashboard. It does not use guest cookies or CSRF; the HMAC is its authentication. Razorpay may retry non-2xx responses.

Payments are test-only. Set `PAYMENT_MODE=test`, `RAZORPAY_KEY_ID` to a key beginning with `rzp_test_`, `RAZORPAY_KEY_SECRET`, and `PAYMENT_HOLD_MINUTES` (default 15). `RAZORPAY_WEBHOOK_SECRET` is optional and is needed only if you configure webhooks; without it, webhook requests are rejected while Checkout signature and captured-payment verification continue to work. Do not provide live keys. Missing API credentials return an explicit configuration error and never bypass payment. All Razorpay secrets remain server-side. Room inventory must have explicitly stored INR prices; no USD conversion is performed for missing or non-INR room currency.

## Admin

All admin endpoints require an unexpired, non-revoked session and the account's server-loaded DynamoDB role to be `ADMIN`.

| Method / URL                              | Request                                   | Result                                                                                                                      |
| ----------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `GET /admin/dashboard`                    | —                                         | Live room counts, booking counts/statuses, today's occupancy, recent bookings, payment capability flag                      |
| `PATCH /admin/users/:userId/role`         | `{ role: "GUEST" \| "ADMIN" }`            | Changes another account's role; only verified active accounts can be promoted and role changes invalidate existing sessions |
| `GET /admin/rooms`                        | —                                         | All active and archived rooms                                                                                               |
| `POST /admin/rooms`                       | Validated room fields                     | Creates active room                                                                                                         |
| `GET /admin/rooms/:roomId`                | —                                         | Room details including image metadata                                                                                       |
| `PUT /admin/rooms/:roomId`                | Complete validated room fields            | Updates active room                                                                                                         |
| `DELETE /admin/rooms/:roomId`             | —                                         | Archives the room; booking/reservation history is retained                                                                  |
| `PATCH /admin/rooms/:roomId/status`       | `{ status: "ACTIVE" \| "ARCHIVED" }`      | Archives or restores a room without deleting its record                                                                     |
| `POST /admin/rooms/:roomId/images`        | Multipart `image`                         | Validates and uploads JPEG/PNG/WebP/AVIF to S3, stores its key and metadata                                                 |
| `DELETE /admin/rooms/:roomId/images`      | `{ key }`                                 | Removes an image attached to the named room                                                                                 |
| `GET /admin/bookings`                     | Paginated filters, sort, cursor           | Search/filter/sort/paginate booking snapshots via GSI2/GSI1                                                                 |
| `GET /admin/bookings/:bookingId`          | —                                         | Complete admin-safe booking detail, pricing, payment/refund state, and audit timeline                                       |
| `POST /admin/bookings/:bookingId/check-in`| Optional override & reason                | Idempotently transitions `CONFIRMED -> CHECKED_IN` (with audit log)                                                         |
| `POST /admin/bookings/:bookingId/check-out`| Optional override & reason               | Idempotently transitions `CHECKED_IN -> CHECKED_OUT` (with audit log)                                                       |
| `POST /admin/bookings/:bookingId/cancel`  | Optional `reason`, `allowCheckedInCancel` | Idempotently cancels booking, releases eligible room-nights, and records audit log                                          |
| `POST /admin/bookings/:bookingId/refund`  | `{ amount?, reason, idempotencyKey }`     | Idempotent full or partial refund in integer paise with concurrency lock                                                    |
| `PATCH /admin/bookings/:bookingId/status` | `{ status: "CANCELLED" \| "COMPLETED" }` | Legacy status transition endpoint (audited)                                                                                 |
| `GET /admin/availability`                 | `from`, `to`, `roomId`, `status`          | UTC room-by-day availability calendar (max 60 nights, checkout exclusive)                                                   |
| `GET /admin/reports/revenue`              | `from`, `to`, `roomId`, `groupBy`         | Server-side gross/captured/refunded/net revenue report in paise & INR (max 366 days)                                        |
| `GET /admin/guests`                       | `search`, `role`, `accountStatus`, `cursor`| Paginated guest directory with booking counts & captured spend (secrets redacted)                                           |
| `GET /admin/guests/:userId`               | —                                         | Redacted guest profile, booking history, and audit timeline                                                                 |
| `PATCH /admin/guests/:userId/status`      | `{ accountStatus, reason? }`              | Updates guest status (`ACTIVE`, `SUSPENDED`, `DISABLED`) with self-protection & audit log                                   |
| `GET /admin/audit-logs`                   | `entityType`, `entityId`, `actorUserId`, `from`, `to`, `cursor` | Paginated persistent administrator audit history                                                  |
| `GET /admin/bookings`                     | Optional `status`, `from`, `to`, `search` | Search/filter booking and guest snapshots                                                                                   |
| `PATCH /admin/bookings/:bookingId/status` | `{ status: "CANCELLED" \| "COMPLETED" }` | Cancels eligible future bookings or marks a checked-out booking completed                                                   |
| `POST /admin/test-payments/order`         | `{ amount }` in whole INR rupees          | Creates a Razorpay Test Mode order tagged for admin testing; does not create a hotel booking                                |
| `POST /admin/test-payments/verify`        | Razorpay order, payment, and signature IDs | Verifies the tagged order and captured payment with Razorpay before returning a success result                               |
| `GET /admin/operations/health`            | Optional `refresh=true\|false`             | Operational health snapshot: uptime, request/latency/error summary, DynamoDB timing, cached provider status, alert config   |
| `GET /admin/operations/errors`            | `windowMinutes`, `errorCode`, `route`, `severity`, `limit`, `offset` | Bounded grouped error summary with recent safe `requestId` samples (no PII or stack traces) |
| `GET /admin/operations/failed-payments`   | `from`, `to`, `paymentStatus`, `failureCode`, `bookingStatus`, `limit`, `offset` | Safe failed-payment monitor (explicitly labels `SIMULATED` vs `RAZORPAY_TEST`; audited) |
| `GET /admin/content`                      | `type?`, `status?`, `limit?`, `cursor?`   | Paginated editorial content list across all lifecycle states (`DRAFT`, `PUBLISHED`, `ARCHIVED`)                           |
| `POST /admin/content/:type`               | Validated editorial payload               | Creates a new editorial item (defaults to `DRAFT`) with unique slug lock and audit event                                   |
| `GET /admin/content/:type/:id`            | —                                         | Single editorial item with admin metadata, version, and resolved asset URLs                                               |
| `PUT /admin/content/:type/:id`            | Partial/full validated fields + `expectedVersion?` | Updates editorial item with optimistic concurrency (`409` on stale version) and cache invalidation              |
| `PATCH /admin/content/:type/:id/publish`  | `{ expectedVersion?, expectedUpdatedAt? }` | Validates required fields/assets (`422` if incomplete), sets `PUBLISHED`, invalidates public cache                         |
| `PATCH /admin/content/:type/:id/unpublish`| `{ expectedVersion?, expectedUpdatedAt? }` | Transitions `PUBLISHED -> DRAFT`, invalidates public cache                                                                 |
| `PATCH /admin/content/:type/:id/archive`  | `{ expectedVersion?, expectedUpdatedAt? }` | Soft-archives item (`ARCHIVED`), removes from public endpoints, invalidates public cache                                  |
| `PATCH /admin/content/:type/:id/restore`  | `{ expectedVersion?, expectedUpdatedAt? }` | Restores `ARCHIVED -> DRAFT`                                                                                              |
| `PATCH /admin/content/:type/reorder`      | `{ items: [{ id, sortOrder, expectedVersion? }] }` | Bulk updates display order (rejects duplicate IDs/sortOrders)                                                     |
| `DELETE /admin/content/:type/:id`         | —                                         | Soft-archives item (`ARCHIVED`)                                                                                           |
| `POST /admin/content/:type/:id/assets`    | Multipart `image` + `altText?` + `field?` | Validates MIME/magic-bytes/size, uploads to S3 `public/content/...`, attaches metadata                                   |
| `DELETE /admin/content/:type/:id/assets/:assetId` | —                                 | Detaches and deletes asset (`409 ASSET_IN_USE` if referenced by published content)                                        |

The admin payment endpoints require CSRF verification and are limited to 20 requests per IP every 15 minutes. The test-payment panel uses Razorpay Standard Checkout in Test Mode; it does not create a hotel booking. Administrators may cancel pending-payment bookings but cannot confirm them or mark them paid. Only server-verified captured Test Mode payments can confirm a booking. Admin transitions and booking rules are described in [the database schema](../database/schema.md).

## Rate limits and validation

Authentication requests are limited to 10 attempts per IP per 15 minutes; OTP endpoints have an additional IP limit, per-account resend cooldown, expiry, and attempt cap. Guest booking creation is limited to 20 per IP per hour. Room image uploads are limited to 30 per IP per hour and capped by configured file size. Public asset redirects only sign objects under the allowlisted public prefix; no private asset endpoint exists until an ownership model is introduced. All request bodies and query filters are validated server-side; status changes are allowlisted.


---

# REFERENCE — DynamoDB schema and access patterns

# DynamoDB schema and booking model

The CloudFormation template defines one on-demand table (`hotel-elara-main`) with string primary-key attributes `PK` and `SK`, plus three all-projection GSIs:

| Index | Partition key | Sort key | Used for |
|---|---|---|---|
| Base table | `PK` | `SK` | Room detail, booking detail, and room-night reservations |
| `GSI1` | `GSI1PK` | `GSI1SK` | Room catalog and a guest's bookings |
| `GSI2` | `GSI2PK` | `GSI2SK` | Admin booking list, admin guest list (`GSI2PK=USERS`), and global audit log list (`GSI2PK=AUDIT_LOGS`) |
| `GSI3` | `GSI3PK` | `GSI3SK` | Legacy payment-order lookup and audit logs by actor (`GSI3PK=AUDIT_ACTOR#<actorUserId>`) |
| `GSI2` | `GSI2PK` | `GSI2SK` | Admin booking list |
| `GSI3` | `GSI3PK` | `GSI3SK` | Current and retried Razorpay order lookup |

## Item layouts

| Entity | Keys | Index keys | Important attributes |
|---|---|---|---|
| Room | `PK=ROOM#<roomId>`, `SK=META` | `GSI1PK=ROOMS`, `GSI1SK=ACTIVE#<roomId>` or `ARCHIVED#<roomId>` | room fields, status, timestamps, S3 image keys/metadata (asset ID, category, MIME type, size, visibility, uploader, timestamps, optional ETag) |
| Booking | `PK=BOOKING#<bookingId>`, `SK=META` | `GSI1PK=USER#<userId>`, `GSI1SK=<createdAt>#<bookingId>`; `GSI2PK=BOOKINGS`, `GSI2SK=<createdAt>#<bookingId>`; optional `GSI3PK=PAYMENT_ORDER#<orderId>`, `GSI3SK=BOOKING#<bookingId>` | guest/rooms snapshot (`rooms[]` + legacy `roomId`/`roomName` mirrors), dates, adults/children/guestCount, server-calculated `pricing` (subtotal, promo discount, GST, service fee, total), `promo`, `cancellationPolicy`, `timeline[]`, `invoiceId`, email statuses, booking status, payment status, amount in paise, demo payment attempt ID, optional Razorpay order/payment/transaction IDs, hold expiry |
| Payment-order lookup | `PK=PAYMENT_ORDER#<orderId>`, `SK=BOOKING#<bookingId>` | `GSI3PK=PAYMENT_ORDER#<orderId>`, `GSI3SK=BOOKING#<bookingId>` | bookingId, prior orderId, 90-day TTL; retained when a failed order is retried |
| Room-night reservation | `PK=ROOM#<roomId>`, `SK=NIGHT#YYYY-MM-DD` | none | bookingId, `status=HELD`, `ACTIVE`, or `RELEASED`; hold expiry epoch while held |
| Razorpay webhook event | `PK=RAZORPAY_EVENT#<eventId>`, `SK=META` | none | event type, booking/order/payment references, processed time, 90-day TTL |
| User | `PK=USER#<userId>`, `SK=META` | none | profile, optional normalized email/phone, primary registration channel, Argon2id password hash, role, separate contact verification/account state, timestamps |
| Contact uniqueness lock | `PK=UNIQUE#EMAIL#<sha256>` or `UNIQUE#PHONE#<sha256>`, `SK=CONTACT` | none | userId, createdAt; transactionally created with the user and conditionally replaced on contact change |
| OTP challenge | `PK=OTP#<userId>`, `SK=<purpose>#<channel>` | none | challenge ID, destination, HMAC OTP hash, expiry, attempt count, consumedAt, numeric TTL; purposes separate registration, login, contact-change, and password-recovery challenges |
| SMS test OTP | `PK=TESTOTP#<sha256(phone)>`, `SK=CHALLENGE` | none | challenge ID, HMAC OTP hash, encrypted resend copy, issue/resend/expiry times, attempts, numeric TTL |
| Session | `PK=SESSION#<sha256(sessionToken)>`, `SK=META` | none | sessionId, userId, token hash, CSRF hash, expiry/activity/revocation metadata, numeric TTL |
| Admin bootstrap marker | `PK=SYSTEM#AUTH`, `SK=ADMIN_BOOTSTRAP` | none | completion timestamp; conditional write makes initial role promotion one-time |
| Audit log | `PK=AUDIT#<entityType>#<entityId>`, `SK=<createdAt>#<auditId>` | `GSI2PK=AUDIT_LOGS`, `GSI2SK=<createdAt>#<auditId>`; `GSI3PK=AUDIT_ACTOR#<actorUserId>`, `GSI3SK=<createdAt>#<auditId>` | actorUserId, actorEmail, actorRole, action, entityType, entityId, sanitized before/after summaries, reason, requestId, createdAt |
| Editorial content | `PK=CONTENT#<contentType>#<contentId>`, `SK=META` | `GSI1PK=CONTENT#<contentType>`, `GSI1SK=<status>#<paddedSortOrder>#<contentId>` | contentType (`DINING_OVERVIEW`, `DINING_ITEM`, `GALLERY`, `TESTIMONIAL`, `SETTINGS`), slug, status (`DRAFT`, `PUBLISHED`, `ARCHIVED`), sortOrder, version, publishedAt, createdBy/updatedBy, image asset references |
| Editorial slug lock | `PK=UNIQUE#CONTENT_SLUG#<contentType>#<slug>`, `SK=LOCK` | none | contentType, contentId, slug, createdAt; transactionally created on create and swapped on slug change |
| Editorial asset metadata | `PK=CONTENT_ASSET#<assetId>`, `SK=META` | `GSI1PK=CONTENT_ASSET#<ownerContentType>#<ownerContentId>`, `GSI1SK=<createdAt>#<assetId>` | assetId, key (`public/content/...`), mimeType, size, altText, visibility, uploadedBy, timestamps |

Passwords are stored only as Argon2id hashes. Account OTP challenges store only an HMAC. The SMS test page stores an HMAC for verification and an AES-GCM-encrypted OTP copy for same-code resends; successful verification removes the encrypted copy and expires the record. Production access is administrator-only and restricted to the administrator's verified number. Session and CSRF tokens are stored only as SHA-256 hashes. Contact uniqueness locks store hashes of normalized email/phone values rather than duplicating raw contact data.

## Access patterns

- Browse/filter active rooms: query `GSI1` with `GSI1PK=ROOMS`, then filter status and requested features/rate in the service. No table scan.
- Room detail: base-table `GetItem`.
- Check room-night occupancy: consistent `BatchGetItem` of at most 98 nights for the room. Unprocessed keys are retried with bounded backoff; the repository returns an explicit error rather than treating incomplete results as available.
- Guest booking history: query `GSI1` with `GSI1PK=USER#<userId>`, descending by creation time. For existing accounts, set `userId` to the former subject so existing GSI owner keys remain valid; repository reads also tolerate legacy `userSub` records.
- Admin booking list: query `GSI2` with `GSI2PK=BOOKINGS`, descending by creation time.
- Payment webhook booking lookup: query `GSI3` with `GSI3PK=PAYMENT_ORDER#<orderId>`, then strongly read the booking by its primary key. Historical order lookup items let old events be acknowledged without allowing an old order to confirm a retried booking.
- Booking detail: consistent base-table `GetItem`.
- Dashboard metrics: query room and booking indexes and aggregate current service data.
- User by ID: consistent base-table `GetItem`; user by email/phone: consistent lookup of the corresponding hashed uniqueness item, then user `GetItem`.
- Registration: transactionally insert the user and locks for supplied email/phone contacts with `attribute_not_exists` conditions to prevent duplicate identities under concurrent requests. Every account has a primary email or SMS contact; its verification controls activation.
- OTP verification: transactionally condition on challenge ID, HMAC, expiry, remaining attempts, and unconsumed status while applying the user verification/password update.
- SMS test OTP: conditional writes enforce resend cooldowns and rotation; verification consumes the challenge and its encrypted resend copy. Development use is loopback-only; production use requires an authenticated administrator, while valid Indian mobile numbers are not required to be pre-verified on the admin account.
- Session lookup/revocation: consistent `GetItem`/conditional `UpdateItem` by the session token hash. Code checks `expiresAtEpoch`; TTL cleanup is not an authorization check.

## Booking atomicity and transaction limits

Dates are interpreted as UTC calendar dates (`YYYY-MM-DD`). Check-in must be after the current UTC date; checkout must be later than check-in and is not reserved as a night. A stay may have at most 98 occupied nights. Creating a pending booking (single or multi-room) and its temporary holds is one transaction: room-active `ConditionCheck` per room, booking `Put`, and one conditional reservation `Put` per room-night, at most 100 actions. Each night write permits only an absent reservation or one marked `RELEASED`. Concurrent writes to the same room-night key cannot both succeed.

Modifying a `PENDING_PAYMENT` or `CONFIRMED` booking atomically updates the booking item (conditioned on `updatedAt`), releases removed room-nights to `RELEASED`, and reserves newly added room-nights in one transaction (at most 100 actions).

After a server-verified captured payment, a transaction conditionally changes the booking from `PENDING_PAYMENT` to `CONFIRMED` and all its room-night holds from `HELD` to `ACTIVE`. The transaction also checks that the current order matches and the hold has not expired; with 98 nights it uses at most 99 actions. Failed or expired holds are never confirmed.

Expiration and cancellation conditionally change the booking and its held room nights in one transaction, setting the booking to `EXPIRED` or `CANCELLED` and the nights to `RELEASED`. Hold items deliberately do not use DynamoDB TTL: availability and checkout requests release expired holds synchronously, because TTL deletion is asynchronous. A later checkout may retry with a new order; previous order IDs are retained for event lookup, while only the current order can confirm the booking.

## Status transitions

```text
PENDING_PAYMENT -> CONFIRMED  (only after server-verified captured payment and before hold expiry)
PENDING_PAYMENT -> EXPIRED    (hold expiry)
PENDING_PAYMENT -> CANCELLED (guest or admin cancellation)
CONFIRMED -> CANCELLED       (before check-in; guest or admin)
CONFIRMED -> COMPLETED  (after check-out; admin only)
```

Payment status is stored separately: `CREATED`, `FAILED`, `CAPTURED`, or `EXPIRED`. New orders use Razorpay Payments Test Mode only, and the browser receives only the public `rzp_test_` key ID. Room prices used for display and checkout must already be explicitly stored in INR; a missing or non-INR currency is rejected rather than converted at a guessed exchange rate. Existing room records with another currency must be repriced and updated deliberately before checkout. Missing credentials fail checkout; they never bypass payment or create a confirmed booking. No live-payment, settlement, or real-money flow is implemented. Historical bookings retain their stored status and currency.

The booking item stores the provider payment ID in both `razorpayPaymentId` and `razorpayTransactionId`; the latter is the transaction identifier shown to guests and administrators. To backfill older records that have `razorpayPaymentId` but lack `razorpayTransactionId`, run `node server/scripts/backfill-razorpay-transaction-ids.js` for a dry run, then add `--apply` to write the missing attribute. The update is conditional and never overwrites an existing transaction ID.

## Existing-account migration

The profile importer preserves the former subject as `userId`, imports only profile fields, assigns `GUEST`, clears verification, and sets `PASSWORD_RESET_REQUIRED`. It never imports a password. Users must complete the normal email reset and fresh verification flow; optional phone values must be valid Indian mobile numbers. The importer is safe to rerun for records already imported in this state and stops on conflicting identity data. It does not update or delete bookings.

## Editorial content lifecycle, caching, and migration

- **Access patterns**: Public content endpoints query `GSI1` with `GSI1PK=CONTENT#<contentType>` and `begins_with(GSI1SK, "PUBLISHED#")`, never a table `Scan`. Slug lookups read `PK=UNIQUE#CONTENT_SLUG#<contentType>#<slug>`, `SK=LOCK` and then `GetItem` on the content item. Admin lists support `type`, `status`, `limit`, and cursor pagination.
- **Lifecycle**: `DRAFT -> PUBLISHED` (requires valid required fields and image assets), `PUBLISHED -> DRAFT` (unpublish), `DRAFT/PUBLISHED -> ARCHIVED` (soft delete), `ARCHIVED -> DRAFT` (restore). Updates and transitions enforce optimistic concurrency (`version` / `updatedAt`) and return `409 CONTENT_CONFLICT` on stale writes.
- **Caching**: Public endpoints use a bounded in-process cache (`publicContentCache`) with `Cache-Control: public, max-age=60, stale-while-revalidate=300`, `ETag`, `Last-Modified`, and `304 Not Modified` support. Mutations immediately invalidate the cache in the same process. Multi-instance deployments require a shared cache/invalidation backend (e.g. Redis) or rely on the short 60s TTL.
- **Migration**: `npm run content:migrate --prefix server` idempotently seeds fixture content into `DRAFT` (or `PUBLISHED` with `--publish`), supports `--dry-run` and `--overwrite`, and skips existing items by default. `MemoryRepository` seeds the same editorial items in development when `seedContent=true`.


---

# REFERENCE — AWS setup and provider configuration

# AWS and delivery setup

## DynamoDB and S3

The repository includes [dynamodb-s3.yml](./dynamodb-s3.yml). It creates the single-table layout (`hotel-elara-main`, `PK`/`SK`, and `GSI1`–`GSI3`), enables server-side encryption, point-in-time recovery, and TTL cleanup on the numeric `ttl` attribute, and maintains the existing private S3 bucket for room and public website assets. The bucket has public access blocked, bucket-owner-enforced ownership, SSE-S3, versioning, HTTPS-only access, and retention protections. Razorpay order lookup uses `GSI3`; update the existing stack before enabling payment webhooks.

Deploy or update the data stack with the AWS CLI:

```powershell
aws cloudformation deploy --template-file docs/aws/dynamodb-s3.yml --stack-name hotel-elara-data --region $env:AWS_REGION
aws cloudformation describe-stacks --stack-name hotel-elara-data --region $env:AWS_REGION --query "Stacks[0].Outputs"
```

Set the returned bucket name in `S3_BUCKET_NAME`, plus `DYNAMODB_TABLE_NAME=hotel-elara-main`, `AWS_REGION`, and `DATA_STORE=dynamodb`. The template provisions data resources and outputs a scoped S3 managed policy ARN, but does not create or attach a compute role or IAM identity.

Run the API on a least-privilege role:

- DynamoDB table and indexes: `dynamodb:GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `BatchGetItem`, `Query` (including `GSI3`), and `TransactWriteItems`.
- Attach the stack's `S3AssetAccessPolicyArn` to the API runtime identity. It grants `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` only for `room-images/*`, and `s3:PutObject`/`s3:GetObject` only for `public/*`. It does not grant bucket listing, ACLs, bucket-policy changes, or private-prefix access.

Use AWS IAM roles in hosted environments and an AWS SSO/default credential chain locally. Never copy credentials into source or a Vite environment variable.

## Authentication configuration

Create a strong random `AUTH_HMAC_SECRET` (at least 32 bytes) and `ADMIN_BOOTSTRAP_TOKEN` (at least 32 bytes) on the API server. Keep both out of source control and frontend variables. After email delivery is configured, provision a verified, active guest account, then send the one-time token to `POST /api/auth/bootstrap-admin` with that account's email. The database conditionally permits only the first promotion. Remove the bootstrap token from the runtime environment after provisioning. The initial administrator can promote/demote other accounts through the CSRF-protected `PATCH /api/admin/users/:userId/role` endpoint; self-role changes are denied, promotions require a verified active account with a password, and role changes revoke the target's existing sessions.

Configure these server-only email variables. `EMAIL_PROVIDER` selects `ses` (the default), `brevo-smtp`, or `brevo-api`. The legacy `SMTP_PROVIDER` setting remains supported; its `brevo` value selects `brevo-smtp`.

- Shared: `EMAIL_PROVIDER`, `SMTP_FROM`, `SMTP_FROM_NAME`
- Amazon SES (`EMAIL_PROVIDER=ses`): `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`
- Brevo SMTP (`EMAIL_PROVIDER=brevo-smtp`): `BREVO_SMTP_HOST`, `BREVO_SMTP_PORT`, `BREVO_SMTP_SECURE`, `BREVO_SMTP_USER`, `BREVO_SMTP_KEY`
- Brevo API (`EMAIL_PROVIDER=brevo-api`): `BREVO_API_KEY`

Use a provider account authorized to send from `SMTP_FROM`. Email delivery is not considered successful unless Nodemailer reports an accepted recipient. Keep credentials in the deployment secret manager or server environment.

For Amazon SES:

- Generate SES SMTP credentials and use the regional endpoint `email-smtp.<region>.amazonaws.com`.
- For SES Mail Manager credentials, use the endpoint, port, and raw username/password from the downloaded credentials file; wait for its ingress endpoint to become active.
- Use port `587` with `SMTP_SECURE=false` for STARTTLS. SES Mail Manager requires STARTTLS and supports ports `25` or `587`; this app's SES Mail Manager setup uses `587`. Standard SMTP endpoints can also use port `465` with `SMTP_SECURE=true` for implicit TLS.
- Set `SMTP_USER` and `SMTP_PASS` to the SES SMTP credentials, not AWS access keys.

For Brevo SMTP, use `smtp-relay.brevo.com`, port `587`, and `BREVO_SMTP_SECURE=false`. Set `BREVO_SMTP_USER` to the SMTP login shown in Brevo and `BREVO_SMTP_KEY` to the SMTP key. For Brevo API, create a Brevo API key and set it as `BREVO_API_KEY`; it is sent only to Brevo's HTTPS transactional email endpoint. Do not use a Brevo API key as an SMTP password. Verify the `SMTP_FROM` sender or domain in Brevo.

Restart the API after changing the provider or credentials.

Never commit `.env`, and never expose these values in logs or `VITE_*` variables.

With SES Mail Manager, confirm the ingress endpoint's rule set and IAM role permit the intended outbound `Send to internet` action. A successful SMTP authentication or HTTP 200 from the OTP API does not prove that the message reached an inbox. Enable Mail Manager ingress and rule-set application logs to trace accepted messages and downstream actions; those logs can contain sender and recipient addresses, so redact them before sharing.

See AWS's [Mail Manager SMTP credential setup](https://docs.aws.amazon.com/ses/latest/dg/smtp-credentials-mail-manager.html) and [Mail Manager logging guide](https://docs.aws.amazon.com/ses/latest/dg/eb-logging.html).

## Razorpay Payments Test Mode

The application uses Razorpay Standard Checkout and the official Node.js SDK in Test Mode only. Configure these values on the API server (local `.env` or the deployment secret manager):

- `PAYMENT_MODE=test`
- `RAZORPAY_KEY_ID=rzp_test_...`
- `RAZORPAY_KEY_SECRET=<Test Mode API secret>`
- `RAZORPAY_WEBHOOK_SECRET=<Test Mode webhook secret>` (optional; only for webhooks)
- `PAYMENT_HOLD_MINUTES=15` (values above 60 are rejected)

Generate the API key pair from the Razorpay Dashboard while Test Mode is selected. The key ID and API secret are required for Checkout. A webhook is optional: Checkout callbacks are independently verified by the server, while webhooks add asynchronous reconciliation. If you configure a Test Mode webhook at `https://<your-api-origin>/api/webhooks/razorpay`, subscribe to `payment.captured` and `payment.failed`, then copy its separate webhook secret into `RAZORPAY_WEBHOOK_SECRET`. Without that value, the webhook endpoint will reject webhook requests, but Checkout can still work. Never set `PAYMENT_MODE=live`, use an `rzp_live_` key, or put either secret in a Vite variable. The API rejects non-test mode and non-test key IDs at startup; missing Test Mode API credentials leave checkout disabled with an explicit server response.

The client sends the server-created order to Standard Checkout and returns its callback fields for HMAC verification. The server independently fetches the payment and confirms only captured payments matching the stored order, INR amount, and booking. Signed webhooks provide asynchronous reconciliation and are deduplicated. A pending booking holds its nights for 15 minutes by default. Application requests release expired holds synchronously; DynamoDB TTL is not used to make rooms available. This showcase cannot process a live charge, settlement, or real-money transaction.

## IndiaHost mobile OTP delivery

The API sends mobile OTPs server-side to IndiaHost's `https://otp.indiahost.org/send_otp.php` endpoint using HTTPS GET query parameters `mobile`, `otp`, `user`, and `key`, built with `URL` and `URLSearchParams`. The `mobile` field includes the `+91` country code followed by the 10-digit number, and the OTP is converted to an integer before encoding. IndiaHost documents plain-text responses and JSON-encoded strings; delivery is accepted only when the decoded response is `SUCCESS` and the HTTP status is successful. Since GET URLs contain credentials and OTP data, never log or expose the full request URL or query string. Keep `INDIAHOST_OTP_USERNAME` and `INDIAHOST_OTP_KEY` in the API server's secret configuration; never put them in the client environment or source control. SMS delivery activates only when both values are present.

Configure `INDIAHOST_OTP_API_URL` (HTTPS endpoint), `INDIAHOST_OTP_USERNAME`, `INDIAHOST_OTP_KEY`, and `INDIAHOST_OTP_TIMEOUT_SECONDS` on the server. The default timeout is 10 seconds. OTP values are generated and HMAC-stored on the server, expire after 300 seconds by default, and cannot be requested again for 180 seconds by default. Change these through `AUTH_OTP_TTL_SECONDS` and `AUTH_OTP_RESEND_COOLDOWN_SECONDS` if required. Automatic retries are disabled to avoid sending duplicate codes. IndiaHost's documented success response does not include a provider request ID, so no provider reference is stored for these sends.

The API writes structured provider diagnostics to the server logs: configured provider hostname, HTTP status, response content type, response byte length, classified response/network category, and request duration. The logs exclude credentials, OTPs, phone numbers, request/response bodies, and SMTP data. In Vercel, inspect the server function logs for the `IndiaHost OTP provider request` event. A `200` with `empty_response` or `unexpected_response` means the request reached an HTTP endpoint but did not return the documented response; a null status with `dns_failure`, `tls_failure`, `network_failure`, or `timeout` points to a connection-stage failure. For `/testotp`, these HTTP 200 outcomes are shown as unconfirmed: the challenge remains available so a code that actually arrived can still be verified, but the site does not claim delivery. No failure category is treated as delivery success.

`/testotp` exercises real SMS delivery and verification. It is enabled by default; set `INDIAHOST_OTP_TEST_PAGE_ENABLED=false` to disable it. In development, it is restricted to loopback requests. In production, set `NODE_ENV=production` and `DATA_STORE=dynamodb`; the page and API require an authenticated administrator, but the destination does not need to be verified on the admin account. Both modes retain IP, per-number resend, and verification-attempt limits. Only use numbers you control or have permission to test. Test codes expire after five minutes, resend is available every minute, and resends during the first three minutes reuse the same code. The existing DynamoDB table stores an HMAC for verification and an encrypted copy only for same-code resends, then removes expired challenges through its `ttl` setting; no separate table is needed.

`/test-email-otp` exercises real email delivery and verification through the selected provider. It shares the `INDIAHOST_OTP_TEST_PAGE_ENABLED` setting with `/testotp` and is enabled by default; set the flag to `false` to disable both pages. In development, it is restricted to loopback requests. In production, set `NODE_ENV=production` and `DATA_STORE=dynamodb`; the page and API require an authenticated administrator. The destination does not need to match an account. Sends are rate-limited per IP and address; only use inboxes you control or have permission to test. Test codes expire after five minutes, resend is available every minute, and resends during the first three minutes reuse the same code. Provider acceptance means the message was accepted for delivery, not that it reached the inbox; check spam and provider delivery logs if necessary. Test challenges share the existing DynamoDB table and are stored as an HMAC plus an encrypted copy only for same-code resends.

## Existing accounts and bookings

Export only permitted profile fields from the existing identity source into an operator-controlled JSON file. Run `node scripts/import-user-profiles.js <path-to-export.json>` from the `server` directory with `DATA_STORE=dynamodb` and the API's IAM role available. The file must contain records with `sub`, `email`, and optional `firstName`, `lastName`, `phoneNumber`. The importer preserves `sub` as `userId`, sets the account to `PASSWORD_RESET_REQUIRED`, clears verification, assigns `GUEST`, and does not import password material or change bookings. Users must reset passwords and reverify; conflicting profiles stop the import for operator review. After the first admin is provisioned, the trusted administrator can promote eligible migrated staff accounts through the protected role endpoint. Keep the export secure and delete it according to your data-retention policy after reconciliation.

## S3 image handling

The API accepts one room image at a time through `POST /api/admin/rooms/:roomId/images` as multipart field `image`. Allowed MIME types are JPEG, PNG, WebP, and AVIF; the server checks file signatures and enforces `S3_UPLOAD_MAX_BYTES` (default 5 MiB). The API stores canonical S3 keys and asset metadata in the room record, and returns short-lived presigned read URLs. Public website images can be synced from `client/src/assets/images` with `npm run assets:sync --prefix server`; the Vite switch remains off until the corresponding S3 version is uploaded. See [S3 asset storage setup](./s3-asset-storage-setup.md) for rollout, IAM, migration, and rollback steps. The API does not expose AWS credentials or public bucket access.

If an S3 upload succeeds but DynamoDB metadata fails, the API attempts to delete the orphaned object. If cleanup also fails, it reports an explicit error and logs safe metadata for operator cleanup.

## Deployment checks

- Use HTTPS and set `NODE_ENV=production`.
- Set `DATA_STORE=dynamodb`; production refuses the memory repository.
- Set `PAYMENT_MODE=test` and configure only Razorpay Test Mode credentials if checkout is enabled. Missing credentials do not confirm bookings.
- API startup fails with the names of missing or invalid required settings: DynamoDB region/table, exact HTTPS `CLIENT_ORIGINS`, a 32-byte `AUTH_HMAC_SECRET`, the selected email provider's credentials and sender, and `S3_BUCKET_NAME`. When email is disabled, the selected provider's credentials may be empty. SMTP username/password credentials must never be set individually.
- Configure AWS credentials for the hosting runtime through its supported identity federation or credential provider chain. On Vercel, do not assume an EC2-style IAM role is attached; use least-privilege credentials with access only to the configured DynamoDB table and S3 bucket. Startup validation does not test AWS connectivity or permissions.
- Keep sessions/OTP expiry checks in application code; DynamoDB TTL is eventual cleanup only.
- Validate DynamoDB transactions and S3 image handling in a non-production AWS environment.
- Never delete any pre-existing identity-service resources as part of this application migration. Resource deletion requires separate explicit approval.


---

# REFERENCE — S3 asset storage and migration

# S3 asset storage setup

Hotel Elara uses the existing private S3 bucket for room photographs and versioned public website media. Vercel continues to host the React/Vite frontend and Express API. The bucket has no public access; the API issues short-lived presigned `GetObject` URLs. No CDN or CloudFront resources are used.

## Architecture and key layout

The existing `RoomImagesBucket` resource in [dynamodb-s3.yml](./dynamodb-s3.yml) is extended in place. It keeps its generated bucket name, has all four Block Public Access settings enabled, uses bucket-owner-enforced ownership, disables ACLs, encrypts objects with SSE-S3, enables versioning, and denies non-HTTPS requests. CloudFormation retains the bucket if the stack is deleted or the resource must be replaced.

Keys are organized by role:

```text
public/
  hotel/<version>/
  rooms/<version>/
  restaurant/<version>/
  facilities/<version>/
  website/<version>/
room-images/<room-id>/<uuid>.<extension>
temporary/uploads/                 # reserved; lifecycle cleanup only
private/                           # reserved; no application upload or read route
```

Prefixes are organizational, not independent security boundaries. Every object remains private. Do not put booking documents, identity records, or other sensitive objects under `public/`. There is currently no booking-document or user-profile image feature; the reserved `private/` prefix has no runtime permissions or access route.

Room image metadata (asset ID, object key, category, MIME type, size, room ID, visibility, uploader, timestamps, and optional ETag) remains embedded in the existing room DynamoDB item. Existing `PK`/`SK`, GSIs, room fields, and old `room-images/` keys are preserved. No new table or migration is required.

## Bucket and IAM configuration

Deploy or update the existing data stack. Review the change set, and use the same stack that owns the current table and room-image bucket:

```powershell
aws cloudformation deploy --template-file docs/aws/dynamodb-s3.yml --stack-name hotel-elara-data --region $env:AWS_REGION
aws cloudformation describe-stacks --stack-name hotel-elara-data --region $env:AWS_REGION --query "Stacks[0].Outputs"
```

The stack outputs `RoomImagesBucketName` and `S3AssetAccessPolicyArn`. Set the returned bucket name as `S3_BUCKET_NAME`. Attach the output managed policy to the API's runtime identity through the deployment platform/IAM operator. It grants object actions only under `room-images/*` and `public/*`; it does not grant bucket-wide listing, ACL changes, policy changes, or access to `private/*`. The template does not create or attach a compute role. DynamoDB access remains a separate existing runtime policy.

`temporary/uploads/` objects expire after the configured retention period. Noncurrent object versions are retained for 30 days by default. Change the CloudFormation parameters only when the retention policy has been reviewed. The template does not delete the current object version on expiration of the noncurrent-version rule.

## Environment variables

Configure these on the Express server only:

| Variable | Default | Purpose |
|---|---:|---|
| `S3_BUCKET_NAME` | empty | Existing bucket output from CloudFormation |
| `AWS_REGION` | empty | Region for AWS SDK v3; credentials use the standard provider chain |
| `S3_UPLOAD_MAX_BYTES` | `5242880` | Maximum room image size (5 MiB) |
| `S3_PUBLIC_ASSET_PREFIX` | `public` | Safe, single path segment for public website media |
| `S3_PUBLIC_ASSET_VERSION` | `v1` | Version path used by the static asset sync command |
| `S3_PRESIGNED_URL_TTL_SECONDS` | `900` | Presigned read lifetime; maximum accepted value is one hour |

Set these Vite variables only after the matching version has been uploaded:

| Variable | Default | Purpose |
|---|---:|---|
| `VITE_USE_S3_ASSETS` | `false` | Switch static media from local `/images` to the API asset endpoint |
| `VITE_S3_PUBLIC_ASSET_VERSION` | `v1` | Must match `S3_PUBLIC_ASSET_VERSION` used for upload |
| `VITE_API_BASE_URL` | `/api` in production | Express API base URL |

Vite variables are public browser configuration. Never put AWS credentials, secrets, or privileged S3 operations in them. Local development imports checked-in images from `client/src/assets/images` by default and does not require AWS.

## Syncing the existing website images

After setting `AWS_REGION`, `S3_BUCKET_NAME`, and `S3_PUBLIC_ASSET_VERSION` in `server/.env` (or the operator shell), run from the repository root:

```powershell
npm run assets:sync --prefix server
```

The command syncs supported images from `client/src/assets/images` to categorized `public/<category>/<version>/` keys. It sets MIME type, immutable browser cache metadata, SSE-S3, and a SHA-256 metadata value. Re-running with identical content is safe. It refuses to overwrite an existing versioned key with different bytes; increment `S3_PUBLIC_ASSET_VERSION` and sync again when replacing an asset. No AWS upload is performed during tests or builds.

Review and optimize image dimensions/compression before syncing. The sync command intentionally does not resize or recompress files. Uploads from the Admin room-management page remain separate: administrators can upload JPEG, PNG, WebP, or AVIF; the API checks size and file signature and writes a unique object key.

## Asset retrieval

With `VITE_USE_S3_ASSETS=true`, the website's image constants point to:

```text
GET /api/assets/public/:category/:version/:filename
```

The Express API allowlists public categories and safe filename/version segments, creates a fresh short-lived S3 GET signature, and responds with a non-cacheable redirect. The object response has immutable cache metadata because public objects use versioned keys. The presigned URL is temporary and is not stored in DynamoDB. Uploaded room images are signed by the API when room records are returned; AWS credentials never reach the browser.

The existing admin upload and delete endpoints remain protected by the administrator session, role check, trusted-origin/CSRF middleware, and per-IP rate limit. Room-image keys remain canonical references in DynamoDB. The service refuses to delete a room image if another room item references the same key. If the DynamoDB reference is removed but S3 deletion fails, the API reports an error and logs the key for operator reconciliation rather than silently reporting success.

Private asset access is intentionally not exposed until a real application feature has a persistent owner relationship and authorization rules. Do not add a generic key-based private read route. When adding such a feature, authorize the asset owner and entity permissions in Express before signing a short-lived URL, and keep private object cache headers private/no-store.

## Migration and rollout

1. Deploy the CloudFormation update to the stack that owns the current bucket; inspect the change set and confirm it does not replace the table or bucket.
2. Set server environment values and apply `S3AssetAccessPolicyArn` to the server runtime identity. Keep the existing room-image prefix permissions until verified.
3. Run `npm run assets:sync --prefix server`. Confirm the command reports all source images as uploaded or unchanged.
4. Build and deploy the frontend with `VITE_USE_S3_ASSETS=true` and a matching `VITE_S3_PUBLIC_ASSET_VERSION`. Deploy the API with the matching S3 prefix/version and presigned TTL.
5. Verify the home page, rooms, hotel/dining/facility pages, and room detail pages in a browser. Verify an image request redirects to a signed S3 URL and that direct unsigned S3 access is denied.
6. Keep the source-controlled files in `client/src/assets/images` during rollout and rollback. Existing room database records that still contain `/images/<filename>` paths are resolved to the corresponding bundled images by the client.

No automatic copy from S3 to DynamoDB is needed for existing room-image records: their S3 object keys and metadata remain unchanged. Existing `/images/<filename>` room fields are resolved to fresh S3 signatures at response time after matching static assets have been synced; their DynamoDB references are not rewritten. With local media enabled, the client maps those legacy paths to the matching imported image. The website-static sync uploads source-controlled assets but does not create DynamoDB records.

## Security considerations

- The bucket stays private; all Block Public Access settings remain enabled and ACLs are disabled.
- HTTPS is enforced by bucket policy. The API uses the server-side AWS credential provider chain.
- Admin upload is rate-limited and accepts only supported image MIME types whose byte signatures match; SVG, executables, and unknown formats are rejected.
- S3 keys are generated by the service, not from client filenames. Object key prefixes are validated and never treated as authorization on their own.
- Public content means intended for display, not publicly readable from the bucket. Short-lived presigned URLs may be visible in browser network tools while valid.
- Do not store presigned URLs in DynamoDB or commit credentials, production URLs, or sensitive files.
- This configuration contains no CDN, CloudFront distribution, edge cache, or CDN custom domain.

## Troubleshooting

| Symptom | Check |
|---|---|
| `S3_NOT_CONFIGURED` | Confirm server-side `AWS_REGION` and `S3_BUCKET_NAME`; restart/redeploy after changes |
| S3 `AccessDenied` | Confirm the API runtime identity has `S3AssetAccessPolicyArn` attached and the object is under an allowed prefix |
| Static asset returns 404 | Confirm category, version, and filename in the URL match the successful sync output |
| `assets:sync` reports different content at an existing key | Increment `S3_PUBLIC_ASSET_VERSION`, sync, and redeploy the frontend with the same version |
| Upload rejected | Confirm actual file bytes match JPEG, PNG, WebP, or AVIF and file size is within `S3_UPLOAD_MAX_BYTES` |
| S3 image deletion reports failure after room metadata update | Use the logged object key to inspect the bucket; the key is no longer referenced by that room and can be reconciled manually |
| Browser keeps showing an old image | Increment the version, upload the new key, and rebuild with the same Vite version; do not overwrite immutable keys |

## Rollback

1. Set `VITE_USE_S3_ASSETS=false` and redeploy the frontend. Vite serves the checked-in assets bundled from `client/src/assets/images`; legacy `/images/<filename>` room records continue to resolve to those bundled files.
2. Do not delete the S3 bucket, old object versions, or room image objects. Existing database records still reference room image keys.
3. Keep the private bucket policy and Block Public Access settings in place. Remove IAM access only after confirming the deployed API no longer needs it.
4. If rolling back the CloudFormation stack, review the change set. `DeletionPolicy: Retain` and `UpdateReplacePolicy: Retain` protect bucket data; do not manually delete retained resources as part of rollback.

## Deployment boundary

Repository changes provide the service, endpoints, asset sync command, CloudFormation configuration, and documentation. They do not deploy AWS resources, upload assets, configure Vercel secrets/IAM, or verify live AWS permissions. Perform those operator actions in a non-production environment first; no live AWS integration test is claimed.


---

# REFERENCE — Elaryn 2.0 Lex and Lambda implementation notes

# Elaryn 2.0 — Hotel Elara integrated virtual assistant

## AWS deployment identity

| Setting | Value |
| --- | --- |
| Lex bot | `Elaryn-2-0` |
| Bot ID | `5WTVMGPODH` |
| AWS Region / locale | `us-east-1` / `en_US` |
| Test alias | `Elaryn2Test` (`FIVJNMT9RP`) |
| Alias status | `Available` |
| Alias target version | `11` |
| Lambda function | `HotelElara-Elaryn2-Fulfillment` |
| Lambda runtime | Python 3.12 |
| Lambda region | `us-east-1` |
| DynamoDB region | `ap-south-1` |
| Payment mode | Razorpay Test Mode only |

The existing `Elaryn` bot (ID `VCRFISLNNO`) is a separate resource and remains untouched.

## Architecture

```text
React website chat widget
  └─ POST /api/chatbot/messages
      └─ Express API gateway
          ├─ trusted-origin and rate-limit checks
          ├─ optional guest-session authentication
          └─ AWS SigV4 → Lex V2 RecognizeText (us-east-1)
              └─ Lex intent recognition and slot collection
                  └─ Lambda fulfillment hook
                      └─ Python handler (read-only)
                          └─ DynamoDB hotel-elara-main (ap-south-1)
                              ├─ active room records
                              ├─ room-night reservation/hold records
                              └─ published facility content

Lambda → Lex response/session attributes → Express → React widget
```

**Fulfillment runs in AWS Lambda, not Express.** Express is the same-origin security and runtime gateway: it validates the request, forwards an authentication boolean and turn ID to Lex, then returns Lex/Lambda's response to the widget. The browser never calls Lex or Lambda directly.

Lex handles natural-language intent recognition and slot collection. The Lambda function `HotelElara-Elaryn2-Fulfillment` handles hotel-specific fulfillment and dialog validation. All 11 custom intents in published bot version 9 have active fulfillment code hooks. `RoomAvailabilityIntent`, `ReservationIntent`, and `FallbackIntent` also have the intent-level dialog code hook enabled. Required booking slots invoke the Lambda after successful capture using `slotCaptureSetting.codeHook`; invalid captured values are cleared and the same slot is re-elicited. The separate `elicitationCodeHook` remains enabled for slot-capture retries.

## Lambda data and behavior

The Lambda execution role is `HotelElaraElaryn2LambdaExecutionRole`. Its inline policy permits:
- `dynamodb:Query` on the existing `hotel-elara-main` table and its `GSI1` index in `ap-south-1`.
- CloudWatch log stream creation and log writes for this function's log group.

It does not have booking-write, payment, or guest-account data permissions.

The handler in `server/lambda/chatbot-fulfillment/index.py`:
- Queries active room records from the existing table's `GSI1` partition.
- Filters rooms by category, bed type, guest count, currency and optional nightly budget.
- Checks room-night records on the base table using a strongly consistent query. Active reservations and unexpired holds block availability; expired holds do not.
- Validates date format, future check-in, checkout after check-in and the 31-night maximum using Hotel Elara's `Asia/Kolkata` calendar date. These validations run during slot capture, before Lex advances to the next required slot, and are repeated during final fulfillment.
- Normalizes Indian day-first dates (`DD/MM/YYYY` and `DD-MM-YYYY`), ISO (`YYYY-MM-DD`), and `today` / `tomorrow` / `day after tomorrow` relative to Kolkata.
- Preserves a short availability follow-up after room discovery, so guests may type check-in date, check-out date and guest count without having to restart with the `Check room availability` quick prompt.
- Reads only published (`PUBLISHED`) facility content.
- Returns hotel contact, address and check-in/check-out information from the configured hotel profile.
- Returns indicative room rates only. These are not a confirmed booking quote; the website must calculate the final taxes, fees, promotions, cancellation terms and availability again before booking.

The Lambda intentionally does not create, modify or cancel bookings, initiate payments, or return guest booking records. Booking/account actions continue through the existing authenticated website and owner-verified Express APIs. Chat must never collect card numbers, CVVs, UPI PINs, passwords or OTPs.

**Source-of-truth boundary:** DynamoDB remains the persisted room and facility data source. The Lambda performs a limited read-only availability check for chat convenience; it does not replace the existing server-side booking quote, hold, payment-verification or booking-creation flow. The final website booking flow remains authoritative.

## IAM and trust boundaries

### Lex → Lambda

The Lambda function has resource-based permissions allowing `lexv2.amazonaws.com` to invoke it only from this account and these two aliases:
- Published test alias `Elaryn2Test`: `arn:aws:lex:us-east-1:971528888670:bot-alias/5WTVMGPODH/FIVJNMT9RP`
- Draft-only console alias `TestBotAlias`: `arn:aws:lex:us-east-1:971528888670:bot-alias/5WTVMGPODH/TSTALIASID`.

The `TestBotAlias` association is only for testing the editable Draft version in the AWS console. The website must continue using the published `Elaryn2Test` alias ID.

### Lambda → DynamoDB

The Lambda execution role is separate from the Lex service role and has read-only Query access to the table and `GSI1`, plus write-only CloudWatch log permissions as described above. Do not grant this function booking or payment mutation permissions.

### Express host → Lex

The API host separately needs `lex:RecognizeText` on the test alias. A narrowly scoped identity policy exists:
- Policy ARN: `arn:aws:iam::971528888670:policy/application/HotelElaraElaryn2LexRuntime`
- Action: `lex:RecognizeText`
- Resource: `arn:aws:lex:us-east-1:971528888670:bot-alias/5WTVMGPODH/FIVJNMT9RP`

That policy is attached to the verified local development identity `HotelElaraBackend`, which is configured in `server/.env`. The deployed Express principal is still unconfirmed because the connected Vercel account showed no project linked to this repository. Do not attach the policy to the Lex service role or an arbitrary IAM role. First identify the actual hosting platform and runtime identity; use a supported short-lived OIDC/STS federation mechanism where available. Until that is configured, the AWS Lex test alias can be exercised locally, but the deployed website's Lex API connection is not live.

Keep the regions separate: `LEX_REGION=us-east-1`; preserve the existing `AWS_REGION` / DynamoDB region configuration for the hotel application in `ap-south-1`.

## Express API contract

- `POST /api/chatbot/messages` receives `{ sessionId, message }`.
- The route is rate-limited, uses `optionalAuth`, and is behind the existing trusted-origin middleware.
- Express passes `elaraAuthenticated` and a unique `elaraTurnId` as Lex request attributes.
- Lambda's JSON response is placed in the Lex session attribute `elarynResponse`; Express returns it only when the turn ID matches the current request.
- Lex session IDs are random browser-session identifiers; they are not identity credentials.
- The route returns only selected response fields (message, intent, room cards, facilities, suggestions and account-action guidance).

## Server environment

Configure these server-only values for the Express runtime:

```dotenv
LEX_REGION=us-east-1
LEX_BOT_ID=5WTVMGPODH
LEX_BOT_ALIAS_ID=FIVJNMT9RP
LEX_LOCALE_ID=en_US
PAYMENT_MODE=test
```

Do not put AWS credentials, Razorpay secrets, guest cookies or other server secrets in Vite/browser variables. Do not move DynamoDB or S3 configuration to `us-east-1` just because Lex is in that region.

## Date-flow implementation status

The deployed Lambda contains the date and room-search follow-up state machine, slot-by-slot validation, fallback recovery, and day-first date parsing. The active test Lambda configuration is:
- Function state: `Active`
- Last update status: `Successful`
- Last modified: `2026-12-09T15:18:02Z`
- Code SHA-256: `RvSxby9IRvzdx1a1j/hGBJPc/2v3teCqM/UwrWxv/g4=`
- Runtime: Python 3.12

The published Lex test alias `Elaryn2Test` now targets bot version `11`. Its alias ID remains `FIVJNMT9RP`, so the website's existing `LEX_BOT_ALIAS_ID` value does not need to change. Version 10 remains available as a rollback target. The separate `TestBotAlias` continues to target Draft for console testing. Check-in/check-out prompts specify `DD/MM/YYYY` for consistent user-facing date convention. The React client must continue sending ISO `YYYY-MM-DD` values to Lex and the API after formatting the selected calendar date for display.

The 31-night maximum applies to the chatbot's search/validation path. The existing website booking quote and booking services remain authoritative for final availability, rates, taxes, fees, promotions, cancellation terms, holds, and booking creation.

## Verification and release status

Verified in AWS on December 9, 2026:
1. Bot `Elaryn-2-0` is `Available`; published alias `Elaryn2Test` is `Available` and points to bot version 11. Version 10 remains available as a rollback target.
2. `Elaryn2Test` (published version 9) and `TestBotAlias` (Draft) both point to the `HotelElara-Elaryn2-Fulfillment` Lambda ARN. Lambda resource permissions remain restricted to these two aliases.
3. All 11 custom intents in bot version 9 have active fulfillment hooks. The `RoomAvailabilityIntent`, `ReservationIntent`, and `FallbackIntent` have their intent-level dialog code hook enabled. The required slots for availability/reservation have successful-capture hooks enabled. Their date prompts specify `DD/MM/YYYY`; the frontend date picker must display that format while preserving ISO `YYYY-MM-DD` values in the API contract.
4. Lambda reports `State=Active` and `LastUpdateStatus=Successful`. Its execution role still has read-only DynamoDB `Query` access and CloudWatch logging only; no booking-write or payment permission was added.
5. Direct Lex Runtime tests against the published v9 alias passed:
   - Past check-in returns `Check-in must be a future date.` and re-elicits `CheckInDate`.
   - Checkout equal to or earlier than check-in returns `Check-out must be later than check-in.` and re-elicits `CheckOutDate`.
   - A stay longer than 31 nights returns `Maximum stay duration is 31 nights.` and re-elicits `CheckOutDate`.
   - Guest counts outside 1–12 are rejected and re-elicited immediately.
   - Unsupported input returns a helpful fallback response.
   - A user can interrupt an availability/reservation flow with `What time is check-in?`; Lex answers with hotel information rather than remaining stuck in the date flow.
6. Multi-turn availability and reservation searches both passed through Lambda to the existing DynamoDB table. Room cards remain indicative rates; the website must recalculate the final booking quote and availability.
7. The facilities intent currently reports that no published facility entry is available. Publish facility CMS entries if a detailed facilities response is required.

GitHub Actions run #57 (run ID `48330224673`) on the main branch:
- `npm ci`: passed.
- Client production build: passed.
- Client/server ESLint: passed.
- Python Lambda `py_compile`: passed.
- Focused Lambda tests: 19/19 passed.
- Full Node suite: 175/181 passed. Six unrelated existing OTP/authentication, editorial image upload, and observability tests still fail; chatbot-specific tests pass.

The AWS Lex runtime alias is verified. Local website testing should use `LEX_BOT_ALIAS_ID=FIVJNMT9RP` and the backend's existing AWS credentials. The deployed Vercel Express runtime identity remains unconfirmed because the connected Vercel account did not show a project linked to this repository; this is separate from the Lex/Lambda/DynamoDB integration.

## Remaining before production website activation

1. Resolve the six remaining unrelated CI test failures without skipping tests or weakening assertions.
2. Identify the actual deployed Express hosting runtime principal and grant only the scoped `lex:RecognizeText` permission (or configure verified OIDC → STS).
3. Verify the React widget end-to-end through the deployed website after its Express host is configured with the Lex runtime identity.
4. Publish facility CMS records if the facilities intent should return detailed facility information.
5. Do not modify or replace the original `Elaryn` bot.


---

# REFERENCE — Cloudinary profile-photo integration

# Cloudinary profile photos

Hotel Elara stores user profile photos in Cloudinary as authenticated image assets. Room photos and website media remain in the existing private S3 bucket; no S3 migration or new bucket is needed.

## Console setup

In the Cloudinary Console, open **Settings → Access Keys** and copy the cloud name, API key, and API secret into the server runtime only:

```env
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
CLOUDINARY_PROFILE_PHOTO_UPLOAD_PRESET=hotel_elara_profile_photos
```

The preset can be created idempotently from the repository after those variables are configured:

```bash
npm run cloudinary:create-profile-photo-preset --prefix server
```

The script creates `hotel_elara_profile_photos` as a signed, authenticated image preset under `hotel-elara/profile-photos`. Running it again reuses the existing preset.

Do not add these values to Vite variables, client `.env` files, or browser code. Create the named preset in **Cloudinary Console → Settings → Upload → Upload presets** with these settings:

- Preset name: `hotel_elara_profile_photos`
- Signing mode: **Signed**; do not enable unsigned uploads
- Asset folder: `hotel-elara/profile-photos`
- Delivery type: **Authenticated**
- Resource type: **Image**
- Use filename or display-name as public ID: disabled
- Unique filename: disabled (the API supplies the UUID-based public ID)

The API still supplies the complete server-generated public ID `hotel-elara/profile-photos/{userId}/{uuid}` and explicitly sets `type=authenticated`, so the browser never uploads directly and cannot choose a folder or public ID. It stores only Cloudinary metadata in the existing user item. Browsers receive a fresh, short-lived signed private-download URL from `GET /api/auth/me`.

## Deployment

Add the three variables to the Vercel server/runtime environment for Preview and Production, then redeploy the API. Keep the existing AWS region, DynamoDB table, and S3 permissions unchanged. Verify upload, replacement, removal, login persistence, and URL refresh with an authenticated guest and administrator account.

Private-download URLs bypass normal CDN caching, so the UI requests them only when the current profile is fetched. Profile uploads are limited to JPEG, PNG, WebP, or AVIF files up to 5 MB and are rate-limited.


---

# REFERENCE — Operations and monitoring runbook

# Operations and Monitoring Guide

## Health checks

- `GET /api/health/live`: process liveness only.
- `GET /api/health/ready`: DynamoDB connectivity/readiness plus cached external-provider status.
- `GET /api/admin/operations/health`: administrator-only detailed health and runtime metrics.
- `GET /api/admin/operations/errors`: grouped server errors.
- `GET /api/admin/operations/failed-payments`: safe failed-payment reporting.

Readiness means the application can reach its required datastore; it does not mean every optional provider is fully operational.

## Logging and observability

The Express server emits structured JSON events with request IDs. Relevant event families include HTTP requests/errors, DynamoDB operation timings/failures, email/SMS provider activity, audit events and alerts. Never log credentials, cookies, OTPs, payment secrets, raw provider URLs or guest PII.

In-process metrics and error aggregation are instance-local and may reset on serverless cold starts. Use centralized hosting/AWS log collection for durable history.

## Incident triage

1. Check liveness and readiness.
2. Record the response's `X-Request-Id`.
3. Inspect the admin operations dashboard and grouped error records.
4. Correlate structured logs by request ID.
5. Check DynamoDB operation type/index and provider failure category.
6. Separate application failures from external-provider outages.

## DynamoDB issues

- Conditional failures can be normal when concurrent clients request the same room-night.
- Throttling requires inspection of table and index metrics.
- Unprocessed batch keys must not be interpreted as unoccupied rooms.
- TTL is cleanup only; authorization, OTP expiry and booking-hold expiry are enforced in application code.

## Payments

The current payment integration is Test Mode only. A captured test payment is not real settlement. Do not use test payment status as proof that a real customer payment occurred.

## Rollback

Use the hosting provider's previous known-good deployment rollback. Revert environment changes separately and redeploy if a configuration change caused the incident. Do not delete DynamoDB, S3 or identity resources during application rollback.


---

# REFERENCE — Release status and known limitations

# Project Release and Status Notes

## Main branch baseline

The current `main` branch documents:
- React/Vite frontend and Express REST API.
- Production DynamoDB single-table repository with in-memory development/test adapter.
- Room catalog, date availability and transactional room-night booking holds.
- Guest/admin authentication, OTP, sessions, admin workflows and audit/operations.
- S3 room/public media and Cloudinary profile photos.
- SES/Brevo email adapters and IndiaHost SMS adapter.
- Razorpay Standard Checkout Test Mode only.
- API documentation and OpenAPI contract.

## Elaryn 2.0 feature branch

- Branch: `feature/elaryn-2-chatbot`
- Pull request: #31 (closed, not merged; draft state recorded by GitHub)
- Adds React chat widget, Express `/api/chatbot/messages`, Lex V2 Runtime integration, Lambda fulfillment source, and tests.
- Lambda reads room inventory, room-night reservations and published facilities; it has no booking-write or payment permissions by design.
- Lex and DynamoDB regions are intentionally separate.
- Do not treat branch code as deployed website functionality until merged, Lambda updated, hosted Express identity configured and website end-to-end tests passed.

## Known limitations

- The contact form does not deliver messages according to the current repository README.
- Razorpay live mode is intentionally unsupported.
- External services need their own credentials, DNS/account verification and IAM identity setup.
- The in-memory development repository does not persist data.
