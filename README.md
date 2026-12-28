# LEXORA — AI Legal Companion

> **"Understand Your Rights. Understand Your Documents."**
> 
> *An advanced, multilingual AI document intelligence platform that simplifies complicated legal contracts, pinpoints hidden risks with supporting evidence, audits missing protective clauses against statutory checklists, and empowers citizens in English, Kannada, and Hindi.*

---

## 1. System Architecture

```mermaid
flowchart TD
    subgraph Client ["Frontend (Next.js & React 18)"]
        UI["Editorial Legal UI (Color: #F3EBDD, #173D32, #B77B50)"]
        Landing["Landing Page"]
        Dashboard["Citizen Dashboard & Sessions Audit"]
        Studio["Split-Screen Analysis Studio"]
        RiskCenter["Risk Detection Center"]
        MissingChecklist["Missing-Clause Diagnostic"]
        PdfPreview["Structural PDF Missing-Clause Preview"]
        VoiceRobot["Interactive Voice Robot Companion"]
        Reports["Executive PDF Export"]
        LangContext["Language Switcher (EN, KN, HI)"]
    end

    subgraph Server ["Backend (FastAPI & Python 3.12)"]
        Router["FastAPI REST Routers (/api/v1)"]
        AuthService["JWT + Google Auth + Session Lifecycle"]
        DocExtractor["PyMuPDF / python-docx / OCR Ingestion"]
        Classifier["Document Classifier"]
        AIEngine["AI Legal Intelligence Pipeline"]
        RAG["Intent-Aware Grounded RAG & Citations"]
        PreviewSvc["Structural PDF Insertion Mapper"]
        VoiceSvc["Deepgram Nova-3 STT & Murf Falcon TTS"]
        PDFGenerator["ReportLab Executive PDF Generator"]
    end

    subgraph AI ["AI Engine & Knowledge Base"]
        Gemini["Google Gemini API (3 Flash / Fallback Chain)"]
        LegalRules["Deterministic Legal Heuristics Engine"]
        Checklists["Category-Specific Statutory Checklists"]
    end

    subgraph Database ["Persistence Layer"]
        DB[(SQLite WAL / PostgreSQL)]
        DiskStore["Local / Volume Storage (Uploads & Reports)"]
    end

    UI --> Router
    Router --> AuthService
    Router --> DocExtractor
    DocExtractor --> Classifier
    Classifier --> AIEngine
    AIEngine --> Gemini
    AIEngine --> LegalRules
    AIEngine --> Checklists
    Router --> RAG
    Router --> PDFGenerator
    Router --> DB
    DocExtractor --> DiskStore
    PDFGenerator --> DiskStore
```

---

## 2. Why LEXORA? (vs. Search Engines & Generic AI)

Search engines return generic articles, and general-purpose AI chatbots often guess or hallucinate legal clauses without inspecting your actual contract pages. **LEXORA** is purpose-built as a structured, evidence-backed Indian legal document workbench:

| Capability | Search Engines (Google / Bing) | Generic AI Chatbots | LEXORA (AI Legal Companion) |
| :--- | :--- | :--- | :--- |
| **Document Parsing** | Cannot read or inspect your PDF / DOCX files | Can scan uploaded files, but output varies per prompt | Automatically parses, classifies & segments PDF / DOCX / TXT into tracked chunks |
| **Evidence & Page Citations** | Links to external web pages, not your file | May paraphrase broadly without consistent page anchors | Maps every risk & Q&A answer to the exact **Page**, **Clause Heading**, and **Quote** |
| **Missing-Clause Audit** | Manual research across dozens of blog posts | Gives ad-hoc suggestions only if prompted well | Proactively audits category checklists (rental, employment, NDA, loan, etc.) |
| **Indian Legal Context** | Mixed jurisdictions (US / UK / Indian blogs) | Trained globally; frequently mixes foreign contract norms | Built specifically for **Indian law** (Contract Act Sec. 27, Stamp Act, Rent rules) |
| **Offline / Fallback Reliability** | Requires internet connection | Completely unavailable without cloud API / quota | **Hybrid engine**: enhances with Gemini when available, falls back to local deterministic analysis |
| **Regional Languages** | Manual external translation needed | Translation quality varies; breaks structured layouts | Native **English, Kannada (ಕನ್ನಡ), and Hindi (हिन्दी)** UI & multilingual risk explanations |
| **End-to-End Workflow** | Search -> Read -> Copy -> Format manually | Single chat thread; no persistent case workbench | Structured **Overview -> Risks -> Obligations -> Q&A -> Exportable PDF Brief** |
| **Privacy & User Isolation** | Tracks search queries | Data often lives in generic chat history | Per-user authentication, isolated document storage, and user-owned deletion controls |

### Why Build LEXORA Instead of Using Google Gemini Directly?
Even though **LEXORA** can optionally use Gemini under the hood when `GEMINI_API_KEY` is configured, it solves four gaps that raw general-purpose AI chat cannot cover reliably on its own:

1. **Deterministic Rules First, LLM Optional:** Direct Gemini scans are probabilistic—re-prompting can yield different results, and API/quota downtime stops the workflow. LEXORA always runs deterministic legal rules (`RiskDetector`, `MissingClauseDetector`, `DocumentSimplifier`) first so core risk scoring works identically even offline.
2. **Audits What Is *Missing*, Not Just What Is Written:** Raw chatbots mostly react to clauses present in the text. LEXORA enforces category-specific protective checklists (e.g., deposit refund timelines, 24-hour landlord entry notice, structural repair duties, liability caps) and supplies standard fallback wording.
3. **Strict Clause & Page Grounding:** Instead of a long chat summary, LEXORA splits documents into page-indexed clause chunks, attaches quoted evidence to every warning, and grounds Q&A retrieval via `RAGEngine` across English, Kannada, and Hindi text.
4. **Citizen-Ready Legal Workbench:** Provides persistent per-user document workspaces, localized EN/KN/HI explanations, Indian stamp-duty/statutory context, and a downloadable PDF executive brief (`ReportGenerator`) without requiring users to know prompt engineering.

### Key Takeaways
- **Proactive vs. Passive:** You don't need to know legal jargon to ask the right prompt—LEXORA automatically runs a complete clause-and-risk audit on upload.
- **Grounded, Not Guessed:** Every risk alert, obligation, and Q&A answer links back to the uploaded document's actual page and section.
- **Built for Indian Real-World Use:** Combines deterministic Indian legal heuristics with optional LLM enhancement so it remains reliable even offline or under API rate limits.

---

## 3. Key Features

### 🏛️ Unique Editorial Legal UI/UX Design
- **Strict Curated Palette**:
  - Primary Background: `#F3EBDD` (Paper parchment tone)
  - Primary Green: `#173D32` (Deep editorial legal green)
  - Secondary Green: `#315D49`
  - Copper Accent: `#B77B50` (Wax-seal warm copper)
  - Charcoal Body Text: `#252B29`
  - Muted Editorial Ink: `#77766E`
  - Crisp Paper Surfaces: `#FFFFFF` and `#FAF6F0`
- **Zero generic AI templates**: Strictly avoids purple-blue and neon gradients. Features classic serif headings (*Newsreader/Georgia*), crisp sans-serif body (*Inter*), thin borders, and paper deckle cards.

### 📄 Document Ingestion & Segmenter
- Accepts **PDF**, **DOCX**, **TXT**, and **Image documents (PNG/JPG)** with file validation up to 25 MB.
- Segments contracts into structured clauses, tracks page numbers, and indexes searchable text chunks.

### ⚖️ Evidence-Grounded Risk Detection Center
- Categorizes findings into **Financial Penalty**, **Termination Rights**, **Liability & Indemnity**, **Restraint of Trade / Non-Compete**, and **Privacy & Inspection**.
- Severity indicators: **High**, **Medium**, **Low**.
- Quotes verbatim text, explains the citizen impact, states the legal rationale (e.g. *Indian Contract Act Section 27* for non-competes), and suggests exact questions to ask an attorney.

### 🔍 Missing-Clause Checklist Diagnostic
- Evaluates documents against category checklists:
  - **Rental / Lease**: 24-hour advance inspection notice, security deposit refund timeline & deductions audit, major structural repair division, mutual termination notice, and force majeure.
  - **Employment & Bonds**: Clear probation duration and written confirmation, personal IP carve-out, standard working hours & overtime, and PoSH Act grievance redressal.
  - **Non-Disclosure Agreements (NDA)**: Standard public domain/subpoena exceptions, sunset expiry term (2-3 years), and return/destruction protocols.
  - **Consumer Loan Agreements**: Transparent APR & fee disclosure, prepayment/foreclosure penalty caps, and default grace/cure periods.
  - **General Contracts**: Mutual termination notice, limitation of liability caps, and governing law/dispute venue.
- Distinguishes **Statutory Mandatory Protections** from **Commercial Recommendations**.
- Provides copy-pasteable recommended standard boilerplate clauses to negotiate into the agreement.

### 🌐 Multilingual Equality (English, Kannada, Hindi)
- Instant 1-click language switching between **English**, **Kannada (ಕನ್ನಡ)**, and **Hindi (हिन्दी)**.
- Simplifies complex clauses into native regional terms without losing legal precision.

### 💬 Grounded & Intent-Aware Conversational Assistant
- **Smart Intent Routing**: Classifies casual greetings (`"hi"`, `"hello"`, `"thanks"`), document overview queries (`"What are in the document details?"`), practical next-step questions (`"what I have to make later"`), and specific clause queries before running document retrieval—so greetings never trigger "missing clause" errors.
- **Plain Everyday Explanations**: Translates legal jargon into simple, clear language across English, Kannada (`ಕನ್ನಡ`), and Hindi (`हिन्दी`) via Gemini (`gemini-3-flash-preview` with automatic model fallback) or deterministic offline RAG.
- **Evidence Citations**: Displays clickable citations with page numbers that jump directly to and highlight matching passages in Studio.

### 🤖 Interactive Multilingual Voice Robot Companion (Deepgram + Murf AI Falcon)
- **Custom Animated Robot Avatar**: Built directly in LEXORA's editorial palette (`#173D32` / `#B77B50`) with live `idle`, `listening`, `thinking`, and `speaking` states across the floating dock, drawer, and Studio controls.
- **Neural STT & TTS (`Deepgram Nova-3` + `Murf Falcon`)**: Records citizen questions in-browser (`MediaRecorder` with silence detection) and speaks answers cleanly using Murf Falcon MultiNative Indic voices (**Anisha** and **Nikhil** toggleable live) across `en-IN`, `kn-IN`, and `hi-IN`, with automatic browser Web Speech fallback when offline or unauthenticated.
- **Spoken Briefings & Portal Navigation**: Supports hands-free **Auto-Listen**, speech speed (`0.85x` / `1.0x` / `1.15x`), 1-tap briefings (**Read Summary**, **Read Top Risks**, **Missing Clauses**, **What to do next?**), and voice navigation commands.

### 🧩 Structural PDF Missing-Clause Preview (`/pdf-preview/[id]`)
- Renders a dedicated page-by-page structural preview showing original contract sections alongside inline dashed **`+ RECOMMENDED MISSING CLAUSE ADDITION`** slots at the exact recommended positions (with page/clause jump outline, EN/KN/HI reasons, copyable wording, and print view).

### 📊 Downloadable Executive PDF Legal Brief
- Generates a PDF report via ReportLab formatted with the LEXORA editorial design, tabular breakdown of obligations, risk matrix, and attorney consultation checklist.

### 🧪 Pre-Packaged Synthetic Demonstration Documents
1. **Residential Tenancy Agreement (Bengaluru)**: Harsh 11-month lock-in, total deposit forfeiture, unrestricted landlord entry, and 24% late penalty interest.
2. **Tech Employment Agreement & Service Bond**: Mandatory 3-year bond with ₹5 Lakh liquidated damages penalty, 2-year post-termination non-compete, and 24/7 on-call availability.
3. **Mutual Non-Disclosure Agreement**: Perpetual confidentiality, missing public domain exclusions, and absence of dispute resolution venue.

---

## 4. Technology Stack

- **Frontend**: Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Lucide React icons, Framer Motion.
- **Backend**: FastAPI, Python 3.12, Pydantic v2, SQLAlchemy, Uvicorn.
- **Document Processing**: PyMuPDF (`fitz`), `python-docx`, Pillow.
- **AI & RAG**: Google Gemini API (`gemini-3-flash-preview` with fallback chain), custom intent-aware RAG retrieval, deterministic legal heuristics engine.
- **Voice AI**: Deepgram Nova-3 Speech-to-Text (`POST /api/v1/voice/stt`), Murf AI Falcon streaming Text-to-Speech (`Anisha` & `Nikhil`, `POST /api/v1/voice/tts`), browser Web Speech fallback.
- **Reports**: ReportLab PDF Generation engine & structural PDF missing-clause preview mapper.
- **Database**: SQLite with WAL mode & foreign keys (`backend/lexora.db`, zero-config default) / PostgreSQL compatible (`users`, `user_sessions`, `documents`, `document_chunks`, `analysis_results`, `risk_findings`, `missing_clause_findings`, `chat_messages`, `generated_reports`).

### 🔐 Authentication & Exit-Ends-Session Lifecycle
- Before signing in, only the **Home** landing page (`/`) and **Sign In** page (`/auth`) are accessible.
- Navigating to **Dashboard**, **Upload**, **Studio**, **Risks**, **Missing Clauses**, **PDF Preview**, or **Reports** while signed out automatically redirects to `/auth?redirect=...`, where users choose **Sign in with Google** (when `GOOGLE_CLIENT_ID` is set), **Demo Account**, or **Sign In / Create Account**.
- Auth tokens are stored in tab-scoped **`sessionStorage`** (not persistent `localStorage`), and active `user_sessions` are automatically closed on server startup—so **exiting the website or restarting the local server ends the login session** and requires signing in again.
- **Collected Login Sessions Panel**: `/dashboard` displays the user's login audit history (method, timestamp, IP, active/ended state) with an **End All Sessions & Sign Out** control.

---

## 5. Quick Start & Execution

### Option A: 1-Click Launch (Windows)
Double-click `run_lexora.bat` or run:
```powershell
.\run_lexora.ps1
```
Both scripts automatically set up `venv` and `frontend/node_modules` if missing, initialize/upgrade the SQLite database (`python -m app.core.init_db`), start both servers, and open `http://localhost:3000`.

### Option B: Manual Startup

#### 0. Environment Configuration (Local)
- **Backend / Docker (`.env`):** Copy `.env.example` to `.env` in the repository root and configure:
  - `SECRET_KEY` (required for JWT signing)
  - `GEMINI_API_KEY` & `DEFAULT_LLM_MODEL=gemini-3-flash-preview` *(optional; offline heuristics run cleanly if omitted)*
  - `DEEPGRAM_API_KEY` & `MURF_API_KEY` (`MURF_MODEL=Falcon`, `MURF_VOICE_EN=Anisha`, `MURF_VOICE_HI=Anisha`, `MURF_VOICE_KN=Nikhil`) *(optional; browser Web Speech runs as automatic fallback)*
  - `GOOGLE_CLIENT_ID` *(optional; enables 1-click Sign in with Google on `/auth`)*
- **Frontend (`frontend/.env.local`):** Set `NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api/v1` and `BACKEND_INTERNAL_URL=http://127.0.0.1:8000`.
*(Both `.env` and `frontend/.env.local` are excluded from Git in `.gitignore`.)*

#### 1. Backend Setup
```powershell
# Create and activate Python virtual environment
py -3.12 -m venv venv
.\venv\Scripts\Activate.ps1

# Install dependencies
pip install -r backend\requirements.txt

# Initialize database & seed Demo Account
$env:PYTHONPATH="backend"
python -m app.core.init_db

# Run unit & API tests
pytest backend\tests\test_backend.py -v

# Launch Backend API server
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
- API Documentation (Swagger): [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- Health Check: [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health)

#### 2. Frontend Setup
```powershell
cd frontend
npm install
npm run dev
```
- Open Web Application: [http://localhost:3000](http://localhost:3000)

---

## 6. Docker Deployment

Both containers run as non-root users with `.dockerignore` exclusions, healthchecks, a multi-stage Next.js production build, and persistent named volumes (`lexora-db`, `lexora-uploads`, `lexora-reports`):

```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`

---

## 7. Project Structure & Code Documentation

The codebase is organized cleanly into a FastAPI backend and a Next.js App Router frontend so developers, reviewers, and contributors can navigate every layer quickly:

```text
Lexora - AI LAW ASSISTANT/
├── README.md                          # Architecture, setup, comparison, and project guide
├── docker-compose.yml                 # Multi-container orchestration (backend + frontend)
├── Dockerfile                         # Backend container build definition
├── .env                               # Local backend environment variables (gitignored)
│
├── backend/
│   ├── requirements.txt               # Python backend dependencies
│   ├── sample_documents/              # Built-in Indian legal sample contracts (.txt)
│   ├── app/
│   │   ├── main.py                    # FastAPI app entry point, CORS, lifespan, routers
│   │   ├── core/                      # Config (.env), security/JWT auth, SQLite/DB setup
│   │   ├── models/                    # SQLAlchemy ORM models (users, sessions, documents, reports)
│   │   ├── schemas/                   # Pydantic request/response schemas
│   │   ├── api/                       # Versioned REST endpoints (auth, documents, analysis, chat, reports, voice)
│   │   └── services/                  # Extraction, deterministic + Gemini analysis, PDF preview mapper, Voice AI, ReportLab export
│   └── tests/
│       └── test_backend.py            # Automated backend API, voice, session, and analysis test suite
│
└── frontend/
    ├── Dockerfile                     # Frontend container build definition
    ├── package.json                   # Next.js, React, Tailwind CSS dependencies
    ├── .env.local                     # Local frontend API URL config (gitignored)
    └── src/
        ├── app/                       # Next.js App Router pages (Home, Auth, Dashboard, Upload, Studio, Risks, Missing, PDF Preview, Reports)
        ├── components/                # Reusable UI modules (Navbar, Auth guard, VoiceRobotAvatar, VoiceAgentWidget, Footer)
        └── lib/                       # API client, sessionStorage Auth context, EN/KN/HI i18n dictionary, hybrid Voice Engine
```

All backend modules (`backend/app/core/`, `models/`, `schemas/`, `api/`, `services/`) and frontend modules (`frontend/src/lib/`, `components/`, `app/`) include file-level and function-level comments describing **what** each module does, **why** it is implemented that way, and **where** it is used.

---

## 8. Legal Safety & Disclaimer

> **IMPORTANT NOTICE:** LEXORA is an educational legal information assistant developed to demystify complex contract language for citizens. LEXORA does not provide formal legal advice, establish attorney-client privilege, or make binding determinations on statutory validity. Citizens should always consult an authorized legal advocate or attorney before signing binding agreements.
