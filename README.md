# Hotel Elara

Initial project structure for **Hotel Elara**, a modern hotel booking and management web application.

## Technology Stack

### Frontend (`client/`)
- React
- Vite
- JavaScript
- React Router
- Tailwind CSS (planned)
- Lucide React (planned)

### Backend (`server/`)
- Node.js
- Express.js
- REST API architecture

### Database & Planned AWS Services
- **Amazon DynamoDB** (AWS SDK for JavaScript v3: `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`)
- **Amazon Lex V2** — Chatbot
- **AWS Lambda** — Chatbot fulfillment and serverless functions
- **Amazon S3** — Hotel images and file storage
- **Amazon SNS** — Notifications
- **Amazon CloudWatch** — Monitoring and logging
- **Amazon Cognito** — Optional authentication

## Project Layout

- `client/` — React + Vite frontend application
- `server/` — Node.js + Express backend API, modular domain folders, chatbot integration layer, and AWS Lambda functions
- `docs/` — Architecture, API, database, and AWS documentation

## Getting Started

1. Install dependencies:
   ```bash
   npm run install:all
   ```
2. Copy environment examples:
   - `client/.env.example` → `client/.env`
   - `server/.env.example` → `server/.env`
3. Start development servers:
   ```bash
   npm run dev
   ```

> **Note:** In production, use IAM roles rather than hardcoding AWS credentials.
