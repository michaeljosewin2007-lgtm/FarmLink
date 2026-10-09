# FarmLink — Connecting Farmers & Buyers

FarmLink is an agricultural marketplace that connects farmers directly with buyers. Farmers can showcase available crops, buyers can publish their requirements and discover relevant listings, and both sides can communicate to coordinate a potential trade.

The application has a React/Vite frontend and an Express API. Local development uses SQLite and local uploads. A free-first public demo can use PostgreSQL and Supabase Storage. See the [deployment guide](./DEPLOYMENT.md) for setup, backups, free-tier limitations, and rollback.

## Features

### Farmer marketplace

- Create and manage crop listings with quantity, quality, availability, and expected price.
- Upload crop images to showcase produce.
- Manage listing status and availability.

### Buyer requirements and matching

- Publish crop requirements, quantities, purchasing preferences, and expected prices.
- Discover matching listings and farmers.
- Match buyer requirements with relevant crop listings and see why listings match.

### Communication and transactions

- Communicate directly between farmers and buyers.
- Discuss crop availability, pricing, and delivery arrangements.
- Coordinate payment and transportation directly between the parties. FarmLink does not process payments or provide logistics services.

### Accounts and multilingual assistance

- Register and sign in with role-oriented farmer and buyer experiences.
- Support Google sign-in, account verification, and listing-management workflows.
- Use Gemini-powered assistance and language support when backend provider credentials are configured, helping make the marketplace accessible to people with different language preferences.

## Technology

| Technology | Purpose |
| --- | --- |
| React and Vite | Frontend and development/build tooling |
| Node.js and Express | Backend API |
| SQLite | Local development database |
| PostgreSQL | Optional cloud database |
| Supabase Storage | Optional cloud image and private chat-attachment storage |
| Google OAuth | Optional Google sign-in |
| Google Gemini API | Optional assistant and translation features |
| Git and GitHub | Version control and source-code hosting |

## Project structure

```text
FarmLink/
├── backend/
│   ├── src/
│   │   ├── controllers/
│   │   ├── database/
│   │   │   └── migrations/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   └── utils/
│   ├── test/
│   ├── uploads/
│   ├── private-uploads/
│   └── package.json
├── frontend/
│   ├── src/
│   └── package.json
├── DEPLOYMENT.md
└── README.md
```

This is a simplified overview and does not list every project file.

## Run locally

### Prerequisites

- Node.js 22 or later.
- npm.
- Google OAuth credentials or a Gemini API key only if you want to use those optional features.

### 1. Clone the repository

```bash
git clone https://github.com/michaeljosewin2007-lgtm/FarmLink.git
cd FarmLink
```

### 2. Install backend dependencies

```bash
cd backend
npm install
```

### 3. Configure the backend

Copy `backend/.env.example` to `backend/.env` and set the values needed for your local setup. By default, leave `DATABASE_URL` unset to use the local SQLite database. Keep API keys, OAuth secrets, JWT secrets, and production credentials in the backend environment only.

### 4. Start the backend

From the `backend/` directory:

```bash
npm start
```

The local API uses port 4000 by default. If that port is already occupied, stop the other process using it or set `PORT` to an available port.

### 5. Install and start the frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. The development server proxies API requests to the local backend. If you use a non-default backend port, update the Vite proxy in `frontend/vite.config.js` to match.

### 6. Run backend tests

From `backend/`:

```bash
npm test
```

## Environment and deployment

Backend and frontend environment-variable examples are provided in `backend/.env.example` and `frontend/.env.example`. Never put database URLs, service-role keys, JWT secrets, Gemini keys, or OAuth secrets into frontend `VITE_*` variables or commit them to version control.

The deployment guide describes a manual, free-first Render, Neon, and Supabase setup. It does not provision services automatically. A cloud database starts empty: local SQLite records and local uploads are not exported or copied. Review provider quotas and free-tier limitations before deploying.

## Future improvements

Potential areas for future work include more advanced matching and recommendations, expanded language support, improved mobile accessibility, and additional analytics and regression coverage.

## Security and privacy

Before a public deployment, verify authentication and authorization, upload validation, access controls for private chat attachments, environment-variable and secret management, database persistence and backups, HTTPS/CORS configuration, input validation, and OAuth redirect settings.

Do not publish database files, real user credentials, private messages, private images, or secrets.

## Vision

FarmLink aims to make it easier for farmers and buyers to discover opportunities and coordinate agricultural trade through crop listings, buyer requirements, matching, and direct communication.

## Author

Michael Josewin — [@michaeljosewin2007-lgtm](https://github.com/michaeljosewin2007-lgtm)

## License

No open-source license has been specified. Unless a license is added to the repository, the code is not automatically granted an open-source license for reuse or redistribution.
