# Personal Finance Dashboard — Product Requirements Document

> **Status:** v1.0 — Current Implementation
> **Stack:** Next.js 14 (App Router) · FastAPI · OpenAI GPT-4o-mini · Vercel · Railway

---

## 1. Product Overview

Personal Finance Dashboard is a full-stack web application that gives users a real-time, data-driven view of their financial health. It combines portfolio analytics, AI-generated insights, and a conversational financial advisor into a single cohesive experience — all personalized from a short onboarding quiz.

### Goals
- [x] Help users understand their net worth, debt burden, and savings rate at a glance
- [x] Provide institutional-grade portfolio analytics without requiring a brokerage account
- [x] Surface actionable, AI-generated financial insights and recommendations
- [x] Recommend credit cards ranked by personal fit (credit score, income, spending profile)
- [x] Work in demo mode (no OpenAI key required) for safe public deployment

---

## 2. User Journey

```
Landing (/) → Onboarding Wizard → Dashboard (/pdashboard) → AI Advisor (/advisor)
                                     ↑
                         Asset Selector (/select)
```

### 2.1 Onboarding Wizard

The entry point for new users. A multi-step form that collects the minimum data needed to personalize the entire app.

- [x] **Income step** — Annual income input
- [x] **Savings step** — Total liquid savings input
- [x] **Credit score step** — FICO score entry
- [x] **Debt step** — Total debt balance input
- [x] **Debt categories step** — Breakdown across Student Loans, Mortgage, Auto Loans, Credit Cards
- [x] **Has portfolio step** — Conditional branch: users with/without investments
- [x] **Assets step** — Select from asset catalog and assign dollar values to each holding
- [x] On submit: POST to `/onboarding/submit`, compute financial ratios, run AI health analysis, persist results
- [x] Results (score, insights, action items) stored server-side in `user_onboarding.json` and in browser `localStorage`

---

## 3. Core Features

### 3.1 Portfolio Dashboard (`/pdashboard`)

Accessed via URL query param `?h=<encoded-holdings>`. Redirects to `/select` if no holdings provided.

- [x] **Portfolio value graph** — Historical price chart using real market return data (CSV-backed)
- [x] **Benchmark comparison** — S&P 500 and Bitcoin simulated from same initial value on the same chart
- [x] **Asset allocation donut chart** — Breakdown across Stocks, Bonds, Cash, Crypto
- [x] **Individual assets table** — Each holding with name, asset class, value, and weight
- [x] **Credit score meter** — Gauge visualization of FICO score from onboarding
- [x] **Total debt card** — Debt balance and debt-to-income ratio
- [x] **Milestones section** — Progress toward financial goals (retirement age, retirement income)

#### Portfolio Analytics (computed client-side from price history)

**Return Quality**
- [x] CAGR / Annualized return
- [x] Rolling 1Y, 3Y, 5Y returns (shown when data is sufficient)

**Risk (Beyond Sharpe)**
- [x] Sortino ratio
- [x] Downside deviation
- [x] Calmar ratio
- [x] Max drawdown
- [x] Ulcer index
- [x] Max drawdown duration (days)

**Market Sensitivity & Benchmark Skill**
- [x] Beta vs S&P 500
- [x] Alpha vs benchmark
- [x] Tracking error
- [x] Information ratio
- [x] R²

**Tail Risk**
- [x] VaR (95%)
- [x] VaR (99%)
- [x] CVaR / Expected Shortfall
- [x] Skewness
- [x] Kurtosis

**Concentration & Diversification**
- [x] HHI (Herfindahl-Hirschman Index)
- [x] Effective number of holdings
- [x] Top holding %
- [x] Top 5 holdings %
- [x] Top 10 holdings %

**Asset Allocation**
- [x] Equity %, Bond %, Cash %, Crypto %

**Volatility & Sharpe**
- [x] Annualized volatility
- [x] Sharpe ratio

**Practical Metrics**
- [x] Liquidity score (estimated % in same-day-sellable assets)

Each metric displays a **sentiment indicator** (positive / neutral / slightly-negative / very-negative) based on industry-standard thresholds.

---

### 3.2 Asset Selector (`/select`)

- [x] Browse the full asset catalog (stocks, bonds, cash, crypto)
- [x] Assign dollar values to each holding
- [x] Navigate to dashboard with holdings encoded in URL

---

### 3.3 AI Financial Advisor (`/advisor`)

Two-tab interface powered by GPT-4o-mini, context-aware from onboarding data.

#### Tab 1: AI Chat
- [x] Multi-turn conversational chat with a financial advisor persona
- [x] System prompt dynamically includes user's income, savings, credit score, debt, portfolio allocation, and individual holdings
- [x] Politely redirects off-topic questions back to personal finance
- [x] Shows "financial profile loaded" badge when onboarding data is present
- [x] Links to onboarding if no profile exists

#### Tab 2: Credit Card Recommendations
- [x] Ranks all cards from the catalog by **match score** (0–100) using GPT-4o-mini
- [x] Computes **approval likelihood** (excellent / good / fair / low) based on credit score vs card requirement
- [x] Each card includes: name, issuer, annual fee, rewards summary, categories, AI reasoning, top 3 highlights
- [x] Cards sorted by match score descending
- [x] Supported card categories: travel, cashback, dining, gas, groceries, business, student, balance-transfer

---

### 3.4 Financial Health Score

Generated server-side after onboarding submission.

- [x] Score **0–1000** computed by GPT-4o-mini based on income, savings rate, credit score, debt-to-income ratio, and portfolio diversification
- [x] Score bands: Poor (0–400) / Fair (401–650) / Good (651–800) / Excellent (801–1000)
- [x] **3 financial insights** — observations about current financial state
- [x] **3 action items** — concrete, specific next steps
- [x] **3 portfolio insights** — holdings analysis, news/trends, allocation suggestions

---

## 4. Backend API

FastAPI service deployed on Railway.

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Liveness check |
| GET | `/assets` | Asset catalog |
| GET | `/user/onboarding` | Stored onboarding results |
| POST | `/portfolio/custom` | Build UserProfile from holdings |
| POST | `/portfolio/custom/price-history` | Historical price series + benchmarks |
| POST | `/onboarding/submit` | Process quiz, run AI health analysis, persist |
| POST | `/advisor/chat` | Multi-turn AI financial chat |
| POST | `/advisor/cards` | AI credit card ranking |

- [x] CORS configured for localhost:3000 and Vercel production URL
- [x] Pydantic v2 schemas for all request/response models
- [x] Demo mode (`DEMO_MODE=true`) — serves pre-computed responses, no OpenAI calls
- [x] Lazy OpenAI client initialization — clear error if `OPENAI_API_KEY` is missing
- [x] Price history backed by real market close-return CSV data (yfinance-fetched)
- [x] S&P 500 and Bitcoin benchmarks simulated from same initial portfolio value

---

## 5. Data

- [x] **Asset catalog** (`assets.json`) — tradable assets across stocks, bonds, cash, crypto with tickers
- [x] **Market returns** (`assets_close_returns.csv`) — historical daily close returns per asset
- [x] **Credit cards** (`credit_cards.json`) — static card catalog with metadata
- [x] **Demo ranked cards** (`demo_ranked_cards.json`) — pre-ranked cards for demo mode
- [x] **User onboarding** (`user_onboarding.json`) — persisted quiz + AI results (single-user, server-side)

---

## 6. Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14 (App Router), TypeScript, React |
| Styling | Tailwind CSS (custom navy/gold design system) |
| Backend | FastAPI, Python 3.13 |
| AI | OpenAI GPT-4o-mini |
| Data | NumPy, Pandas, yfinance |
| Validation | Pydantic v2, pydantic-settings |
| Frontend deploy | Vercel |
| Backend deploy | Railway |
| Testing | pytest (backend), Vitest (frontend) |

- [x] Environment-driven config (`OPENAI_API_KEY`, `DEMO_MODE`, `NEXT_PUBLIC_API_URL`)
- [x] `.env` / `.env.local` for local development

---

## 7. Non-Functional Requirements

- [x] **Demo mode** — full app usable without any API keys (pre-computed AI responses served)
- [x] **Single-user** — no auth, no multi-tenancy; designed as a personal tool
- [x] **Client-side analytics** — all ratio computations run in the browser, no PII sent to backend for analytics
- [x] **Responsive layout** — sidebar + main content area with collapsible navigation
- [x] **Sentiment coloring** — every metric has a threshold-based color signal so users don't need to know the numbers

---

## 8. Future Iterations

The following are not in the current build but represent high-value additions for future versions.

### 8.1 Authentication & Multi-User Support
- Add NextAuth.js or Clerk for user accounts
- Move `user_onboarding.json` persistence to a real database (Postgres / Supabase)
- Allow users to save, name, and compare multiple portfolios

### 8.2 Live Market Data
- Replace CSV-backed price history with a live market data feed (e.g., Polygon.io, Alpha Vantage)
- Real-time portfolio valuation using ticker prices
- Price alerts and watchlist functionality

### 8.3 Bank & Brokerage Integration
- Plaid integration to auto-import transactions and balances
- Read actual holdings from brokerage accounts (Alpaca, Schwab API, etc.)
- Automatic portfolio sync instead of manual entry

### 8.4 Advanced Analytics
- Pairwise asset correlation matrix (requires individual asset return series)
- Sector/country concentration breakdown (requires asset classification data)
- TWR vs IRR (time-weighted vs money-weighted return) with deposit/withdrawal tracking
- Tax drag estimation with lot-level tracking
- Fee drag from weighted expense ratios

### 8.5 Budget & Cash Flow Tracking
- Monthly income/expense tracking with category breakdown
- Spending trends over time
- Budget goal setting with progress meters
- Recurring expense detection

### 8.6 Goal-Based Planning
- Retirement calculator with Monte Carlo simulation
- Emergency fund goal tracker
- Debt payoff timeline (avalanche vs snowball strategy comparison)
- College savings, home down payment planning

### 8.7 Notifications & Alerts
- Email/push alerts when portfolio drops below a threshold
- Monthly financial health score recalculation
- Action item reminders
- Credit score change notifications

### 8.8 Improved AI Advisor
- Streaming responses for the chat interface (currently blocking)
- Claude integration as an alternative to GPT-4o-mini
- Memory across sessions — advisor learns user preferences over time
- Document upload (e.g., analyze a brokerage statement or tax return)

### 8.9 Mobile Experience
- Dedicated mobile layout (currently responsive but desktop-first)
- Native iOS/Android app via React Native or Expo

### 8.10 Data Export & Reporting
- PDF financial health report generation
- CSV export of portfolio history and metrics
- Shareable dashboard snapshots (read-only links)

### 8.11 Expanded Credit Tools
- Full credit report analysis (with user-uploaded report parsing)
- Credit utilization tracker
- Card comparison table with side-by-side features
- Optimal payoff order recommendations across multiple cards

---

*Last updated: March 2026*
