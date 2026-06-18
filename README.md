# 🧠 AI Image Intelligence Pipeline

A serverless AI-powered image analysis app built on AWS. Upload any image and get instant analysis — objects, faces, emotions, text, and receipt line items — all in under 5 seconds.

![Stack](https://img.shields.io/badge/AWS-Lambda-orange) ![Stack](https://img.shields.io/badge/AWS-Rekognition-blue) ![Stack](https://img.shields.io/badge/Next.js-15-black) ![Stack](https://img.shields.io/badge/Cost-$0-green)

---

## ✨ What it does

Upload any image and the pipeline automatically:

- **Detects objects & scenes** — labels everything visible with confidence scores
- **Reads faces** — estimates age range, dominant emotion, gender, smile
- **Extracts text** — reads any words visible in the image
- **Parses receipts** — extracts line items and amounts from receipts/invoices
- **Moderates content** — flags unsafe or explicit content automatically

The Lambda function acts as an **AI agent** — it branches conditionally based on what Rekognition finds. If text is detected, it automatically fires a Textract call to extract structured data.

---

## 🏗️ Architecture
User uploads image

↓

API Gateway → Lambda (presign) → S3 presigned URL

↓

Browser PUT → S3 bucket

↓

S3 event trigger → Lambda orchestrator

↓

┌─────────────────────────────────────┐

│  Parallel Rekognition calls         │

│  • DetectLabels                     │

│  • DetectFaces                      │

│  • DetectText                       │

│  • DetectModerationLabels           │

└─────────────────────────────────────┘

↓ (if text found)

Textract → extract line items
↓

DynamoDB ← store aggregated results

↓

API Gateway → GET /analysis/{id}

↓

Next.js frontend → render analysis card

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15, TypeScript, Tailwind CSS |
| API | AWS API Gateway (HTTP API) |
| Compute | AWS Lambda (Node.js 20) |
| Computer Vision | AWS Rekognition |
| Document AI | AWS Textract (conditional) |
| Database | AWS DynamoDB (on-demand) |
| Storage | AWS S3 |
| Auth | IAM Roles + Presigned URLs |
| Hosting | Vercel (frontend) |

---

## 💰 Cost

**$0** — entirely within AWS free tier:

| Service | Free tier |
|---|---|
| Lambda | 1M requests/month |
| Rekognition | 5,000 images/month |
| Textract | 1,000 pages/month |
| DynamoDB | 25GB + 200M requests |
| S3 | 5GB storage |
| API Gateway | 1M requests/month |

---

## 🚀 Getting Started

### Prerequisites
- AWS account
- Node.js 18+
- npm or yarn

### 1. Clone the repo

```bash
git clone https://github.com/s17anushka/image-intelligence.git
cd image-intelligence
```

### 2. Install dependencies

```bash
npm install
```

### 3. Set up AWS infrastructure

You need to create the following AWS resources:

**S3 Bucket**
Name: image-intelligence-uploads

Region: us-east-1

Block public access: ON

CORS: allow PUT/POST/GET from your domain

**DynamoDB Table**

**IAM Role** — `image-intelligence-lambda-role` with:
- `AmazonRekognitionFullAccess`
- `AmazonTextractFullAccess`
- `AmazonDynamoDBFullAccess`
- `AmazonS3ReadOnlyAccess`
- `AWSLambdaBasicExecutionRole`

**Lambda Functions**
- `image-intelligence-orchestrator` — triggered by S3, runs Rekognition + Textract
- `image-intelligence-api-handler` — handles presign + DynamoDB fetch

**API Gateway (HTTP API)**
- `POST /presign`
- `GET /analysis/{imageId}`
- `GET /{proxy+}`
- `OPTIONS /{proxy+}`

### 4. Configure environment

Create `.env.local`:

```bash
NEXT_PUBLIC_API_URL=https://YOUR_API_ID.execute-api.us-east-1.amazonaws.com
```

### 5. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

---

## 📁 Project Structure

image-intelligence/

├── src/

│   └── app/

│       ├── page.tsx          # Main upload + results UI

│       ├── layout.tsx        # Root layout

│       └── globals.css       # Global styles

├── .env.local                # API URL (not committed)

├── next.config.ts            # Next.js config

└── package.json

---

## 🔑 Key Design Decisions

**Presigned URLs** — The browser uploads directly to S3 without going through the API. This keeps Lambda fast and avoids large payload limits.

**Parallel Rekognition calls** — All 4 detection calls run via `Promise.all()`, keeping total analysis time under 2–3 seconds.

**Conditional Textract** — Textract only fires when `DetectText` finds more than 3 words with >80% confidence. This saves cost and latency on non-document images.

**Single DynamoDB item** — All results stored in one item per image. Reads are single `GetItem` calls — fast and cheap.

---

## 📸 Supported Image Types

- JPEG, PNG, WEBP
- Photos, portraits, landscapes
- Product images and logos  
- Receipts and invoices
- Documents with text
- Any image up to 5MB

---

## 🧩 Extending the Pipeline

Ideas for next steps:
- [ ] Add image history (list past analyses)
- [ ] Support PDF documents via Textract
- [ ] Add object bounding box overlay on the image
- [ ] Export analysis as PDF report
- [ ] Add authentication with AWS Cognito
- [ ] Support video analysis with Rekognition Video

---

## 📄 License

MIT

---

Built with ❤️ using AWS Serverless + Next.js