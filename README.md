# 🌾 FarmLink — Connecting Farmers & Buyers

**FarmLink** is an agricultural marketplace platform designed to connect farmers directly with potential buyers. It helps farmers showcase their available crops and lets buyers publish their requirements, discover relevant listings, and communicate with farmers.

The goal is to make agricultural trade more accessible, transparent, and convenient through technology.

---

## ✨ Features

### 🌱 Farmer Marketplace

* Create and manage crop listings.
* Share crop details, available quantity, quality, and expected price.
* Upload crop images to showcase available produce.
* Manage listing status and availability.

### 🛒 Buyer Requirements

* Publish requirements for specific crops and quantities.
* Specify purchasing preferences and expected prices.
* Discover farmers whose listings match their requirements.

### 🎯 Smart Matching

* Match buyer requirements with relevant crop listings.
* Help buyers discover suitable farmers.
* Provide explanations for why a listing matches a requirement.

### 💬 Communication

* Communicate directly between farmers and buyers.
* Discuss crop availability, pricing, and delivery arrangements.
* Share transaction-related information through the platform's communication workflow.

### 🔐 Authentication & Account Management

* User registration and login.
* Google OAuth integration.
* Role-oriented experiences for farmers and buyers.
* Account verification and listing management workflows.

### 🌐 Multilingual Assistance

* AI-powered assistance using Google's Gemini API.
* Language support designed to make the platform more accessible to users with different language preferences.

### 🤝 Flexible Transactions

* Support communication and coordination between buyers and farmers.
* Allow users to discuss payment and transportation arrangements directly.
* Keep real-world payment and delivery coordination between the parties rather than claiming that FarmLink processes payments or provides logistics services.

---

## 🧰 Tech Stack

FarmLink uses a web-based frontend and backend architecture.

| Technology        | Purpose                                    |
| ----------------- | ------------------------------------------ |
| React             | Frontend user interface                    |
| Vite              | Frontend development and build tooling     |
| Node.js           | Backend runtime                            |
| Express.js        | Backend API and server                     |
| SQLite            | Database for application data              |
| Google OAuth      | Google sign-in integration                 |
| Google Gemini API | AI-powered assistance                      |
| Git & GitHub      | Version control and source code management |

---

## 🏗️ Project Structure

```text
FarmLink/
├── backend/
│   ├── src/
│   │   ├── database/
│   │   ├── services/
│   │   └── utils/
│   ├── uploads/
│   ├── private-uploads/
│   └── package.json
├── frontend/
│   ├── src/
│   ├── public/
│   └── package.json
├── .gitignore
└── README.md
```

*Note: The directory structure above is a simplified overview and may not include every project file.*

---

## ⚙️ Getting Started

Follow these steps to run FarmLink locally.

### Prerequisites

Install the following:

* [Node.js](https://nodejs.org/) — use a version compatible with the project's dependencies.
* [Git](https://git-scm.com/)
* A Google Cloud project with OAuth credentials if Google sign-in is required.
* A Google Gemini API key if AI-powered features are enabled.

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

### 3. Configure backend environment variables

Create a `.env` file inside the `backend/` directory.

```env
PORT=4000
GEMINI_API_KEY=your_gemini_api_key
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
JWT_SECRET=replace_with_a_long_random_secret
```

Configure the variable names and values according to the project's actual configuration. Additional environment variables may be required.

**Security:** Never commit `.env` files, API keys, OAuth secrets, JWT secrets, or private user data to GitHub.

### 4. Start the backend

```bash
npm start
```

Run this command from the `backend/` directory. If the project uses a different start script, check `backend/package.json`.

### 5. Install frontend dependencies

Open a second terminal at the project root:

```bash
cd frontend
npm install
```

### 6. Start the frontend

```bash
npm run dev
```

Open the local URL printed by Vite in your terminal, usually:

```text
http://localhost:5173
```

Make sure the frontend's API configuration points to the backend running locally.

---

## 🔑 Environment Configuration

FarmLink may require configuration for:

* Backend port and frontend API URL.
* Google OAuth client credentials and authorized redirect URLs.
* Gemini API access.
* Authentication and session secrets.
* Database location.
* File and image upload storage.

Use environment variables for sensitive configuration. Never put production secrets directly into frontend code or commit them to version control.

---

## 🔒 Security & Privacy

FarmLink is designed with user accounts, authentication, listings, and communication workflows in mind.

Before deploying publicly, verify:

* Authentication and authorization checks.
* Upload validation and access controls for private files.
* Environment variable and secret management.
* Database persistence, backups, and recovery.
* HTTPS, CORS, rate limiting, and input validation.
* Production-ready Google OAuth redirect URLs.

Do not upload real user credentials, private messages, database files, or private images to a public repository.

---

## 🚀 Roadmap

Potential areas for future development include:

* [ ] Production deployment with a persistent database.
* [ ] Reliable image and file storage.
* [ ] Improved matching and recommendation algorithms.
* [ ] Expanded multilingual support.
* [ ] Enhanced mobile responsiveness and accessibility.
* [ ] Notifications for relevant listings and buyer requirements.
* [ ] Improved analytics for marketplace activity.
* [ ] Additional testing and security improvements.

---

## 🎯 Vision

FarmLink aims to bridge the gap between farmers and buyers by creating a more connected agricultural marketplace.

By combining crop listings, buyer requirements, intelligent matching, and direct communication, the platform seeks to make it easier for both sides to discover opportunities and coordinate agricultural trade.

**Built with technology. Designed to connect agriculture. 🌾**

---

## 👨‍💻 Author

**Michael Josewin**

GitHub: [@michaeljosewin2007-lgtm](https://github.com/michaeljosewin2007-lgtm)

---

## 📄 License

No open-source license has been specified yet. Unless a license is added to this repository, the code is not automatically granted an open-source license for reuse or redistribution.
