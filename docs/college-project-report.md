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
